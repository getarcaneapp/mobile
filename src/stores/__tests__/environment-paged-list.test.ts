import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@/stores/client-manager', () => ({
	useClientManager: {
		getState: () => ({
			client: undefined,
			clientGeneration: 1,
			cacheSessionIdentity: 'session',
			currentUser: { id: 'user' }
		})
	}
}));
vi.mock('@/stores/pinned-items-store', () => ({ usePinnedItemsStore: {} }));
const environmentFilter = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => ({ environmentFilter: () => environmentFilter.ids }) }
}));

import { ListSnapshots } from '@/core/networking/list-snapshots';
import {
	EnvironmentPagedList,
	listCacheKey,
	type EnvironmentFetch
} from '@/stores/environment-paged-list';

type Item = { id: string };

const pagination = (totalItems: number) => ({
	totalPages: 1,
	totalItems,
	currentPage: 1,
	itemsPerPage: 50
});

const fetchOf =
	(ids: string[]): EnvironmentFetch<Item> =>
	async () => ({ items: ids.map((id) => ({ id })), pagination: pagination(ids.length) });

const failing: EnvironmentFetch<Item> = async () => {
	throw new Error('offline');
};

const environments = [{ id: 'env' }];

describe('EnvironmentPagedList snapshots', () => {
	beforeEach(() => ListSnapshots.clear());

	it('seeds a new list from a fresh snapshot of the same query', async () => {
		const cacheKey = listCacheKey('containers', 'env', false);
		await new EnvironmentPagedList<Item>().reload(environments, fetchOf(['a', 'b']), { cacheKey });
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(['a', 'b']);
		expect(seeded.getSnapshot().isLoading).toBe(false);
		const other = new EnvironmentPagedList<Item>(
			50,
			listCacheKey('containers', 'env', false, ['x'])
		);
		expect(other.getSnapshot().items).toEqual([]);
	});

	it('only shows an empty list after the first load, including on cache hits', async () => {
		const cacheKey = listCacheKey('images', 'env', false);
		const list = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(list.getSnapshot().isLoading).toBe(true);
		await list.reload(environments, fetchOf([]), { cacheKey });
		expect(list.getSnapshot()).toMatchObject({ items: [], isLoading: false });
		expect(new EnvironmentPagedList<Item>(50, cacheKey).getSnapshot().isLoading).toBe(false);
		await list.reload(environments, fetchOf(['a']), { cacheKey });
		ListSnapshots.clearResource('images');
		expect(new EnvironmentPagedList<Item>(50, cacheKey).getSnapshot()).toMatchObject({
			items: [],
			isLoading: true
		});
	});

	it('does not keep a failed load', async () => {
		const cacheKey = listCacheKey('volumes', 'env', false);
		await new EnvironmentPagedList<Item>().reload(environments, failing, { cacheKey });
		expect(ListSnapshots.fresh(cacheKey.key)).toBeUndefined();
	});

	it('keeps a load where only some environments failed', async () => {
		const cacheKey = listCacheKey('volumes', 'env', true);
		const fetch: EnvironmentFetch<Item> = async (envID) => {
			if (envID === 'down') throw new Error('offline');
			return { items: [{ id: 'a' }], pagination: pagination(1) };
		};
		const both = [
			{ id: 'up', name: 'Up' },
			{ id: 'down', name: 'Down' }
		];
		await new EnvironmentPagedList<Item>().reload(both, fetch, { cacheKey });
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items).toHaveLength(1);
		expect(seeded.getSnapshot().failedEnvironments).toHaveLength(1);
	});

	it('only reuses failed rows and pagination for the same query', async () => {
		const both = [
			{ id: 'a', name: 'A' },
			{ id: 'b', name: 'B' }
		];
		const list = new EnvironmentPagedList<Item>(10);
		const first = listCacheKey('projects', 'env', true, ['one']);
		const second = listCacheKey('projects', 'env', true, ['two']);
		await list.reload(both, fetchOf(['old']), { cacheKey: first });
		const partial = vi.fn<EnvironmentFetch<Item>>(async (id) => {
			if (id === 'b') throw new Error('offline');
			return { items: [{ id: 'new' }], pagination: pagination(1) };
		});
		await list.reload(both, partial, { cacheKey: first, preservingLoadedRange: true });
		expect(partial).toHaveBeenCalledWith('a', 0, 50);
		expect(list.getSnapshot().items.map((item) => item.id)).toEqual(['a/new', 'b/old']);

		const pending = list.reload(both, partial, { cacheKey: second, preservingLoadedRange: true });
		expect(list.getSnapshot().items).toEqual([]);
		expect(list.getSnapshot().failedEnvironments).toEqual([]);
		await pending;
		expect(partial).toHaveBeenCalledWith('a', 0, 10);
		const seeded = new EnvironmentPagedList<Item>(10, second).getSnapshot();
		expect(seeded.items.map((item) => item.id)).toEqual(['a/new']);
		expect(seeded.failedEnvironments).toHaveLength(1);
	});

	it('pages the captured search without publishing it', async () => {
		const list = new EnvironmentPagedList<Item>();
		const localKey = listCacheKey('containers', 'env', false, ['search']).key;
		const fetch = vi.fn<EnvironmentFetch<Item>>(async (_, start) => ({
			items: [{ id: String(start) }],
			pagination: pagination(51)
		}));
		await list.reload(environments, fetch, { localKey });
		await list.loadMore();
		expect(fetch).toHaveBeenLastCalledWith('env', 50, 50);
		await list.reload(environments, fetch, { localKey, preservingLoadedRange: true });
		expect(fetch).toHaveBeenLastCalledWith('env', 0, 100);
		expect(ListSnapshots.fresh(localKey)).toBeUndefined();
	});

	it('does not reuse rows between unkeyed loads', async () => {
		const list = new EnvironmentPagedList<Item>();
		await list.reload(environments, fetchOf(['old']));
		await list.reload(environments, failing);
		expect(list.getSnapshot().items).toEqual([]);
	});

	it('does not keep a load that a change overtook', async () => {
		const cacheKey = listCacheKey('networks', 'env', false);
		const fetch: EnvironmentFetch<Item> = async () => {
			ListSnapshots.clearResource('networks');
			return { items: [{ id: 'a' }], pagination: pagination(1) };
		};
		await new EnvironmentPagedList<Item>().reload(environments, fetch, { cacheKey });
		expect(ListSnapshots.fresh(cacheKey.key)).toBeUndefined();
	});

	it('shows no loader when a seeded empty list reloads', async () => {
		const cacheKey = listCacheKey('projects', 'env', false);
		await new EnvironmentPagedList<Item>().reload(environments, fetchOf([]), { cacheKey });
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		const loading: boolean[] = [];
		seeded.subscribe(() => loading.push(seeded.getSnapshot().isLoading));
		await seeded.reload(environments, fetchOf(['a']), { cacheKey });
		expect(loading).not.toContain(true);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(['a']);
	});

	it('carries removed rows into the snapshot', async () => {
		const cacheKey = listCacheKey('containers', 'env', false);
		const list = new EnvironmentPagedList<Item>();
		await list.reload(environments, fetchOf(['a', 'b']), { cacheKey });
		list.updateItems((items) => items.filter((item) => item.id !== 'a'));
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(['b']);
	});

	it.each([
		{ outcome: 'succeeded', fetch: fetchOf(['new']), expected: ['new'] },
		{ outcome: 'failed', fetch: failing, expected: [] }
	])('ignores a late prefetch after a mounted reload $outcome', async ({ fetch, expected }) => {
		const cacheKey = listCacheKey('images', 'env', false);
		let release = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const prefetch = new EnvironmentPagedList<Item>().reload(
			environments,
			async () => {
				await gate;
				return { items: [{ id: 'old' }], pagination: pagination(1) };
			},
			{ cacheKey }
		);
		await new EnvironmentPagedList<Item>().reload(environments, fetch, { cacheKey });
		release();
		await prefetch;
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(expected);
	});

	it('does not overwrite a newer snapshot from another list', async () => {
		const cacheKey = listCacheKey('containers', 'env', false);
		const mounted = new EnvironmentPagedList<Item>();
		await mounted.reload(environments, fetchOf(['a', 'b']), { cacheKey });
		await new EnvironmentPagedList<Item>().reload(environments, fetchOf(['c']), { cacheKey });
		mounted.updateItems((items) => items.filter((item) => item.id !== 'a'));
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(['c']);
	});

	it('does not write the snapshot while a reload is in flight', async () => {
		const cacheKey = listCacheKey('images', 'env', false);
		const list = new EnvironmentPagedList<Item>();
		await list.reload(environments, fetchOf(['a', 'b']), { cacheKey });
		let release: () => void = () => {};
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});
		const pending = list.reload(
			environments,
			async () => {
				await gate;
				throw new Error('offline');
			},
			{ cacheKey }
		);
		list.updateItems((items) => items.filter((item) => item.id !== 'a'));
		release();
		await pending;
		const seeded = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(seeded.getSnapshot().items.map((item) => item.id)).toEqual(['a', 'b']);
	});

	it('holds its key only while subscribed', async () => {
		const cacheKey = listCacheKey('volumes', 'env', false);
		const list = new EnvironmentPagedList<Item>(50, cacheKey);
		expect(ListSnapshots.isHeld(cacheKey.key)).toBe(false);
		const unsubscribe = list.subscribe(() => {});
		expect(ListSnapshots.isHeld(cacheKey.key)).toBe(true);
		const other = listCacheKey('volumes', 'env', false, ['x']);
		await list.reload(environments, fetchOf([]), { cacheKey: other });
		expect(ListSnapshots.isHeld(cacheKey.key)).toBe(false);
		expect(ListSnapshots.isHeld(other.key)).toBe(true);
		unsubscribe();
		expect(ListSnapshots.isHeld(other.key)).toBe(false);
	});

	it('keys all-agent lists by the agent filter', () => {
		const all = listCacheKey('containers', 'env', true);
		environmentFilter.ids = ['a', 'b'];
		const filtered = listCacheKey('containers', 'env', true);
		const single = listCacheKey('containers', 'env', false);
		environmentFilter.ids = [];
		expect(filtered.key).not.toBe(all.key);
		expect(single.key).toBe(listCacheKey('containers', 'env', false).key);
	});

	it('drops agent labels when only one agent is shown', async () => {
		const list = new EnvironmentPagedList<Item>();
		await list.reload([{ id: 'up', name: 'Up' }], fetchOf(['a']));
		expect(list.getSnapshot().items.map((item) => [item.id, item.environmentName])).toEqual([
			['a', undefined]
		]);
		expect(list.getSnapshot().environments).toEqual([{ id: 'up', name: 'Up' }]);
	});

	it('shows the catalog failure instead of an empty list', async () => {
		const cacheKey = listCacheKey('networks', 'env', true);
		const list = new EnvironmentPagedList<Item>();
		await list.reload([], fetchOf(['a']), { cacheKey, unavailableMessage: 'Server unreachable' });
		expect(list.getSnapshot().errorMessage).toBe('Server unreachable');
		expect(list.getSnapshot().isLoading).toBe(false);
		expect(ListSnapshots.fresh(cacheKey.key)).toBeUndefined();
	});
});

it('keeps a page loaded while other agents are still reloading', async () => {
	let finishSlow: () => void = () => {};
	const slow = new Promise<void>((resolve) => (finishSlow = resolve));
	const fetch: EnvironmentFetch<Item> = async (envID, start) => {
		if (envID === 'slow') await slow;
		const ids = envID === 'slow' ? ['s'] : [start === 0 ? 'f1' : 'f2'];
		return {
			items: ids.map((id) => ({ id })),
			pagination: { ...pagination(envID === 'slow' ? 1 : 2), itemsPerPage: 1 }
		};
	};
	const list = new EnvironmentPagedList<Item>(1);
	const reload = list.reload(
		[
			{ id: 'fast', name: 'Fast' },
			{ id: 'slow', name: 'Slow' }
		],
		fetch
	);
	await vi.waitFor(() => expect(list.getSnapshot().hasMore).toBe(true));
	await list.loadMore();
	finishSlow();
	await reload;
	expect(list.getSnapshot().items.map((item) => item.id)).toEqual(['fast/f1', 'fast/f2', 'slow/s']);
	expect(list.getSnapshot().hasMore).toBe(false);
});
