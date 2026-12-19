import { expect, it, vi } from 'vite-plus/test';

import { startEnvironmentChangeWatcher } from '@/core/environment-change-watcher';
import { ListSnapshots } from '@/core/networking/list-snapshots';
import { changedDashboardEnvironments } from '@/stores/dashboard-refresh-triggers';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

const ids = Array.from({ length: 50 }, (_, i) => String(i));
const frame = (revision: number) => ({
	changes: ids.map((environmentID) => ({
		environmentID,
		epoch: 'same',
		kinds: { container: revision, image_update: revision, lifecycle: revision }
	}))
});
const load = vi.fn();

vi.mock('react-native', () => ({
	AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) }
}));
vi.mock('@/stores/client-manager', () => ({
	useClientManager: {
		getState: () => ({
			authState: 'authenticated',
			apiGeneration: 'v3',
			client: {
				transport: {},
				withSignal: () => ({ events: { changesStream: () => [frame(1), frame(2)] } })
			}
		}),
		subscribe: () => () => {}
	}
}));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => ({ hasLoaded: true, load }) }
}));

it('publishes one scoped mutation per resource and environment in a single flush', async () => {
	vi.useFakeTimers();
	const clear = vi.spyOn(ListSnapshots, 'clearResource');
	const changed = vi.fn();
	const unsubscribe = useResourceMutationStore.subscribe(changed);
	const stop = startEnvironmentChangeWatcher();
	try {
		await vi.advanceTimersByTimeAsync(250);
		expect(changed).toHaveBeenCalledTimes(1);
		const { versions, version } = useResourceMutationStore.getState();
		expect(Object.keys(versions)).toHaveLength(251);
		expect(Object.values(versions).every((v) => v === 1)).toBe(true);
		expect(version('environments')).toBe(1);
		expect(changedDashboardEnvironments({}, versions, ids)).toEqual(ids);
		expect(clear).toHaveBeenCalledTimes(6);
		expect(load).toHaveBeenCalledTimes(1);
	} finally {
		stop();
		unsubscribe();
		clear.mockRestore();
		vi.useRealTimers();
	}
});
