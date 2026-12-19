import { AppState } from 'react-native';

import { hasPermission } from '@/core/auth/permissions';
import { ListSnapshots, listSnapshotMaxAgeMs } from '@/core/networking/list-snapshots';
import type { Identifiable } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import {
	EnvironmentPagedList,
	type EnvironmentFetch,
	type ListCacheKey
} from '@/stores/environment-paged-list';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useResourceMutationStore, type ResourceKind } from '@/stores/resource-mutation-store';
import {
	containersListFetch,
	containersListKey,
	imagesListFetch,
	imagesListKey,
	networksListFetch,
	networksListKey,
	projectsListFetch,
	projectsListKey,
	resourceListPageSize,
	volumesListFetch,
	volumesListKey
} from '@/stores/resource-list-queries';

type Target = {
	kind: ResourceKind;
	permission: string;
	key: (environmentID: EnvironmentID, allEnvironments: boolean) => ListCacheKey;
	fetch: (client: ArcaneClient) => EnvironmentFetch<Identifiable>;
};

const targets: readonly Target[] = [
	{
		kind: 'containers',
		permission: Permission.Containers.list,
		key: containersListKey,
		fetch: containersListFetch
	},
	{
		kind: 'projects',
		permission: Permission.Projects.list,
		key: projectsListKey,
		fetch: projectsListFetch
	},
	{
		kind: 'images',
		permission: Permission.Images.list,
		key: imagesListKey,
		fetch: imagesListFetch
	},
	{
		kind: 'volumes',
		permission: Permission.Volumes.list,
		key: volumesListKey,
		fetch: volumesListFetch
	},
	{
		kind: 'networks',
		permission: Permission.Networks.list,
		key: networksListKey,
		fetch: networksListFetch
	}
];

const settleDelayMs = 400;
const changeDelayMs = 1500;
const refreshAgeMs = Math.min(60_000, listSnapshotMaxAgeMs / 2);
const minimumGapMs = 5000;
const maximumUnaggregatedEnvironments = 4;

export function changedResourceKinds(
	versions: Readonly<Record<string, number>>,
	previous: Readonly<Record<string, number>>
): Set<string> {
	const kinds = new Set<string>();
	for (const [key, value] of Object.entries(versions)) {
		if (previous[key] !== value) kinds.add(key.slice(0, key.indexOf('::')));
	}
	return kinds;
}

export function startListPrefetch(): () => void {
	let timer: ReturnType<typeof setTimeout> | undefined;
	let dueAt = 0;
	let pendingKinds: Set<string> | 'all' = 'all';
	const inFlight = new Set<string>();
	const startedAt = new Map<string, number>();

	const prefetch = async (
		target: Target,
		client: ArcaneClient,
		environmentID: EnvironmentID,
		allEnvironments: boolean
	) => {
		const cacheKey = target.key(environmentID, allEnvironments);
		const now = Date.now();
		const age = ListSnapshots.age(cacheKey.key, now);
		if (inFlight.has(cacheKey.key) || ListSnapshots.isHeld(cacheKey.key)) return;
		if (age !== undefined && age < refreshAgeMs) return;
		if (now - (startedAt.get(cacheKey.key) ?? 0) < minimumGapMs) return;
		if (startedAt.size > 64) startedAt.clear();
		startedAt.set(cacheKey.key, now);
		inFlight.add(cacheKey.key);
		try {
			const environments = await useEnvironmentsStore
				.getState()
				.listEnvironments(environmentID, allEnvironments, { refresh: false });
			if (
				useClientManager.getState().client !== client ||
				ListSnapshots.isHeld(cacheKey.key) ||
				target.key(environmentID, allEnvironments).key !== cacheKey.key
			)
				return;
			await new EnvironmentPagedList(resourceListPageSize).reload(
				environments,
				target.fetch(client),
				{ aggregates: true, cacheKey }
			);
		} catch {
		} finally {
			inFlight.delete(cacheKey.key);
		}
	};

	const run = () => {
		timer = undefined;
		const kinds = pendingKinds;
		pendingKinds = new Set();
		const { authState, apiGeneration, client, activeEnvironmentID, allEnvironmentsPreview } =
			useClientManager.getState();
		if (authState !== 'authenticated' || !client || AppState.currentState !== 'active') return;
		if (
			allEnvironmentsPreview &&
			apiGeneration !== 'v3' &&
			useEnvironmentsStore.getState().enabledEnvironments().length > maximumUnaggregatedEnvironments
		)
			return;
		for (const target of targets) {
			if (kinds !== 'all' && !kinds.has(target.kind)) continue;
			if (!hasPermission(target.permission, activeEnvironmentID)) continue;
			void prefetch(target, client, activeEnvironmentID, allEnvironmentsPreview);
		}
	};

	const schedule = (delayMs = settleDelayMs, kinds: Set<string> | 'all' = 'all') => {
		if (kinds === 'all' || pendingKinds === 'all') pendingKinds = 'all';
		else for (const kind of kinds) pendingKinds.add(kind);
		const at = Date.now() + delayMs;
		if (timer !== undefined) {
			if (dueAt <= at) return;
			clearTimeout(timer);
		}
		dueAt = at;
		timer = setTimeout(run, delayMs);
	};

	const unsubscribe = useClientManager.subscribe((state, previous) => {
		if (
			state.authState !== previous.authState ||
			state.client !== previous.client ||
			state.currentUser?.id !== previous.currentUser?.id ||
			state.cacheSessionIdentity !== previous.cacheSessionIdentity ||
			state.activeEnvironmentID !== previous.activeEnvironmentID ||
			state.allEnvironmentsPreview !== previous.allEnvironmentsPreview
		)
			schedule();
	});
	const appState = AppState.addEventListener('change', (state) => {
		if (state === 'active') schedule();
	});
	const unsubscribeMutations = useResourceMutationStore.subscribe((state, previous) => {
		const kinds = changedResourceKinds(state.versions, previous.versions);
		if (kinds.size > 0) schedule(changeDelayMs, kinds);
	});
	schedule();
	return () => {
		if (timer !== undefined) clearTimeout(timer);
		unsubscribe();
		unsubscribeMutations();
		appState.remove();
	};
}
