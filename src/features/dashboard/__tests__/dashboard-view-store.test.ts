import { beforeEach, expect, it, vi } from 'vite-plus/test';

const mocks = vi.hoisted(() => {
	const environment = (id: string, status: string) => ({ id, name: id, status, enabled: true });
	const counts = vi.fn(async (_args: { envID: string }) => ({ total: 3 }));
	const updateCount = vi.fn(async (_id: string) => 2);
	const activities = vi.fn(async (_args: { envID: string }) => ({ data: [] }));
	const client = {
		volumes: { counts, list: vi.fn() },
		activities: { listPaginated: activities }
	};
	return {
		counts,
		updateCount,
		activities,
		manager: { client, currentUser: { id: 'u' }, activeEnvironmentID: 'a' },
		environments: {
			hasLoaded: true,
			environments: [environment('a', 'online'), environment('b', 'offline')],
			dockerInfoByEnvironmentID: {},
			load: async () => undefined
		}
	};
});

vi.mock('@/stores/client-manager', () => ({
	useClientManager: { getState: () => mocks.manager }
}));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => mocks.environments }
}));
vi.mock('@/stores/busiest-containers-store', () => ({ useBusiestContainersStore: {} }));
vi.mock('@/stores/dashboard-overview-store', () => ({ useDashboardOverviewStore: {} }));
vi.mock('@/stores/dashboard-stream-store', () => ({ useDashboardStreamStore: {} }));
vi.mock('@/stores/system-stats-history-store', () => ({ useSystemStatsHistoryStore: {} }));
vi.mock('@/stores/image-update-count-store', () => ({
	useImageUpdateCountStore: { getState: () => ({ setCounts: () => undefined }) }
}));
vi.mock('@/features/updates/environment-updates', () => ({
	environmentUpdateCount: mocks.updateCount
}));

import { createDashboardViewStore } from '../dashboard-view-store';

beforeEach(() => {
	mocks.counts.mockClear();
	mocks.updateCount.mockClear();
	mocks.activities.mockClear();
});

it('counts reachable agents without asking or waiting for an offline one', async () => {
	const store = createDashboardViewStore(() => false);
	await store.getState().loadData();
	for (const request of [mocks.counts, mocks.activities])
		expect(request.mock.calls.map(([args]) => args.envID)).toEqual(['a']);
	expect(mocks.updateCount.mock.calls.map(([id]) => id)).toEqual(['a']);
	expect(store.getState()).toMatchObject({
		volumesTotal: 3,
		volumeCounts: { a: 3 },
		volumeCountUnavailableEnvironmentIDs: ['b'],
		updateCountUnavailableEnvironmentIDs: ['b']
	});
});

it('ignores counts from a load that a newer refresh replaced', async () => {
	const slow = Promise.withResolvers<{ total: number }>();
	mocks.counts.mockReturnValueOnce(slow.promise);
	const store = createDashboardViewStore(() => false);
	const first = store.getState().loadData();
	await vi.waitFor(() => expect(mocks.counts).toHaveBeenCalledTimes(1));
	await store.getState().loadData(true);
	slow.resolve({ total: 99 });
	await first;
	expect(store.getState().volumesTotal).toBe(3);
	expect(store.getState().isLoading).toBe(false);
});
