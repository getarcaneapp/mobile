import { expect, it, vi } from 'vite-plus/test';

import type { ArcaneClient } from '@/sdk';

import { EventsStore } from '../events-store';

it('polls an unchanged first page without visiting older events or losing pagination', async () => {
	const first = { id: '1', timestamp: '2026-01-02T00:00:00Z', title: 'Start' };
	const readOlder = vi.fn(() => '2026-01-01T00:00:00Z');
	const older = {
		id: '2',
		get timestamp() {
			return readOlder();
		}
	};
	let totalItems = 2;
	const listPaginated = vi.fn(async ({ start }: { start: number }) => ({
		data: start === 0 ? [{ ...first }] : [older],
		pagination: { totalItems, itemsPerPage: 1 }
	}));
	const store = new EventsStore();
	store.configure({ events: { listPaginated } } as unknown as ArcaneClient);
	await store.reload();
	await store.loadMore();
	const before = store.getSnapshot();
	await store.poll();
	expect(store.getSnapshot()).toBe(before);
	totalItems = 3;
	await store.poll();
	expect(readOlder).not.toHaveBeenCalled();
	expect(store.getSnapshot().events).toBe(before.events);
	expect(store.getSnapshot()).toMatchObject({ totalItemCount: 3, hasMore: true });
	first.title = 'Changed';
	await store.poll();
	expect(store.getSnapshot().events[0]?.title).toBe('Changed');
	await store.loadMore();
	expect(listPaginated).toHaveBeenLastCalledWith(expect.objectContaining({ start: 2 }));
});

it('starts in the loading state for each new client but not a returning tab', async () => {
	const client = {
		events: { listPaginated: async () => ({ data: [], pagination: { totalItems: 0 } }) }
	} as unknown as ArcaneClient;
	const store = new EventsStore();
	expect(store.getSnapshot().isLoading).toBe(true);
	expect(store.configure(client)).toBe(true);
	expect(store.getSnapshot().isLoading).toBe(true);
	await store.reload();
	expect(store.configure(client)).toBe(false);
	expect(store.getSnapshot().isLoading).toBe(false);
	expect(store.configure({ events: client.events } as ArcaneClient)).toBe(true);
	expect(store.getSnapshot().isLoading).toBe(true);
});

it('clears a failed initial load on an unchanged empty poll', async () => {
	const listPaginated = vi
		.fn()
		.mockRejectedValueOnce(new Error('offline'))
		.mockResolvedValue({
			data: [],
			pagination: { totalItems: 0 }
		});
	const store = new EventsStore();
	store.configure({ events: { listPaginated } } as unknown as ArcaneClient);
	await store.reload();
	expect(store.getSnapshot().errorMessage).toBeDefined();
	await store.poll();
	expect(store.getSnapshot().errorMessage).toBeUndefined();
	expect(store.getSnapshot().totalItemCount).toBe(0);
});

it('keeps a deleted event out of a poll that was already in flight', async () => {
	const events = ['1', '2'].map((id) => ({ id, timestamp: `2026-01-0${id}T00:00:00Z` }));
	const response = () => ({
		data: [...events],
		pagination: { totalItems: 5, itemsPerPage: 2 }
	});
	const listPaginated = vi.fn(async (_query: { start: number }) => response());
	const client = {
		events: { listPaginated, delete: async () => undefined, stats: async () => ({ total: 4 }) }
	} as unknown as ArcaneClient;
	const store = new EventsStore();
	store.configure(client);
	await store.reload();
	const inFlight = Promise.withResolvers<ReturnType<typeof response>>();
	listPaginated.mockReturnValueOnce(inFlight.promise);
	const poll = store.poll();
	const [first] = store.getSnapshot().events;
	if (!first) throw new Error('Expected an event');
	await store.delete(first);
	inFlight.resolve(response());
	await poll;
	expect(store.getSnapshot().events.map((event) => event.id)).toEqual(['2']);
	await store.loadMore();
	expect(listPaginated).toHaveBeenLastCalledWith(expect.objectContaining({ start: 1 }));
});
