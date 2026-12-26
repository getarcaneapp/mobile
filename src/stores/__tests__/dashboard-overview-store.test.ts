import { expect, it, vi } from 'vite-plus/test';

const manager = vi.hoisted(() => ({
	listener: undefined as ((state: { client: unknown }) => void) | undefined
}));
vi.mock('@/stores/client-manager', () => ({
	useClientManager: {
		subscribe: (listener: (state: { client: unknown }) => void) => {
			manager.listener = listener;
			return () => {};
		}
	}
}));

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { useDashboardOverviewStore } from '@/stores/dashboard-overview-store';

const overview = () => useDashboardOverviewStore.getState();

it('drops the previous account data and its late responses when the client changes', async () => {
	let respond: (value: { data: { id: string }[] }) => void = () => {};
	const listByEnvironmentPaginated = vi
		.fn()
		.mockResolvedValueOnce({ data: [{ id: 'event' }] })
		.mockReturnValue(new Promise((resolve) => (respond = resolve)));
	const client = {
		transport: {},
		jobs: { list: async () => ({ jobs: [] }) },
		events: { listByEnvironmentPaginated },
		activities: { listPaginated: async () => ({ data: [] }) }
	} as unknown as ArcaneClient;
	const input = { client, environmentIDs: ['0'], supportsV3: false };
	await overview().load(input);
	expect(overview().events.value).toHaveLength(1);

	const pending = overview().load(input);
	manager.listener?.({ client: {} });
	expect(overview().events).toEqual({ status: 'idle', value: [] });
	respond({ data: [{ id: 'late' }] });
	await pending;
	expect(overview().events).toEqual({ status: 'idle', value: [] });
});
