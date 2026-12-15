import { AppState } from 'react-native';

import { mapWithConcurrency } from '@/core/networking/pagination-loader';
import { Permission } from '@/sdk/models/role/Permission';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { usePodmanStatusStore } from '@/stores/podman-status-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

export function podmanCandidateIDs(
	environments: readonly { id: string; enabled: boolean }[],
	activeEnvironmentID: string,
	canRead: (id: string) => boolean
): string[] {
	const ids = new Set([
		activeEnvironmentID,
		...environments.filter((environment) => environment.enabled).map((e) => e.id)
	]);
	return [...ids].filter(canRead);
}

export function startPodmanStatusWatcher(): () => void {
	let generation = 0;
	let transport: object | undefined;

	const refresh = async () => {
		generation += 1;
		const token = generation;
		const { authState, apiGeneration, client, currentUser, activeEnvironmentID } =
			useClientManager.getState();
		const store = usePodmanStatusStore.getState();
		if (client?.transport !== transport) {
			transport = client?.transport;
			store.reset();
		}
		if (
			authState !== 'authenticated' ||
			apiGeneration !== 'v3' ||
			client === undefined ||
			currentUser === undefined
		) {
			store.reset();
			return;
		}
		const ids = podmanCandidateIDs(
			useEnvironmentsStore.getState().environments,
			activeEnvironmentID,
			(id) => User.hasPermission(currentUser, Permission.Podman.read, id)
		);
		const results = await mapWithConcurrency(ids, 4, async (id) => ({
			id,
			status: await client.podman.status({ envID: id }).catch(() => undefined)
		}));
		if (token !== generation) return;
		const latest = usePodmanStatusStore.getState();
		for (const id of Object.keys(latest.statuses))
			if (!ids.includes(id)) latest.setStatus(id, undefined);
		for (const { id, status } of results) if (status) latest.setStatus(id, status);
	};

	const unsubscribeClient = useClientManager.subscribe((state, previous) => {
		if (
			state.authState !== previous.authState ||
			state.apiGeneration !== previous.apiGeneration ||
			state.client !== previous.client ||
			state.currentUser !== previous.currentUser ||
			state.activeEnvironmentID !== previous.activeEnvironmentID
		)
			void refresh();
	});
	const enabledKey = (environments: readonly { id: string; enabled: boolean }[]) =>
		environments
			.filter((environment) => environment.enabled)
			.map((environment) => environment.id)
			.join(',');
	const unsubscribeEnvironments = useEnvironmentsStore.subscribe((state, previous) => {
		if (enabledKey(state.environments) !== enabledKey(previous.environments)) void refresh();
	});
	const unsubscribeMutations = useResourceMutationStore.subscribe((state, previous) => {
		if (
			Object.keys(state.versions).some(
				(key) => key.startsWith('podman') && state.versions[key] !== previous.versions[key]
			)
		)
			void refresh();
	});
	const appState = AppState.addEventListener('change', (state) => {
		if (state === 'active') void refresh();
	});
	void refresh();
	return () => {
		generation += 1;
		unsubscribeClient();
		unsubscribeEnvironments();
		unsubscribeMutations();
		appState.remove();
	};
}
