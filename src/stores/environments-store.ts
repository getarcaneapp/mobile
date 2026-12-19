import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { cachedClient } from '@/core/networking/use-cached-client';
import { progressiveFanOut } from '@/core/networking/pagination-loader';
import { boundedDirectResponse, RemoteDataLimits } from '@/core/networking/remote-data-limits';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { Keys, storage } from '@/core/storage';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { ActionItems } from '@/sdk/models/dashboard';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentColorStore } from '@/stores/environment-color-store';
import {
	noEnvironmentFilter,
	normalizedEnvironmentFilter,
	parsedEnvironmentFilters,
	shownEnvironments,
	toggledEnvironmentFilter
} from '@/stores/environment-filter';

export function environmentDisplayName(environment: Pick<Environment, 'id' | 'name'>): string {
	return environment.name ? environment.name : `Agent ${environment.id}`;
}

export interface ListEnvironment {
	id: EnvironmentID;
	name?: string;
}

export interface EnvironmentDetailStreams {
	configure(client: ArcaneClient | undefined): void;
	start(options: { dashboardStream: boolean }): void;
	stop(): void;
	reconcile(environments: Environment[]): void;
	prioritizeStats(ordered: Environment[]): void;
	refreshSnapshots(environmentIDs?: string[]): Promise<void>;
	isStreaming(): boolean;
	actionItems(environmentID: string): ActionItems | undefined;
}

const noopStreams: EnvironmentDetailStreams = {
	configure: () => {},
	start: () => {},
	stop: () => {},
	reconcile: () => {},
	prioritizeStats: () => {},
	refreshSnapshots: async () => {},
	isStreaming: () => false,
	actionItems: () => undefined
};

let streams: EnvironmentDetailStreams = noopStreams;

const runtimeEnvironmentFields = new Set([
	'lastSeen',
	'lastHeartbeat',
	'lastPollAt',
	'agentRoundTripMs',
	'agentOpenStreams',
	'agentTunnelStats'
]);
const nameCollator = new Intl.Collator(undefined, { numeric: true });
let sortedEnabledSource: Environment[] | undefined;
let sortedEnabled: Environment[] = [];

export function registerEnvironmentDetailStreams(implementation: EnvironmentDetailStreams) {
	streams = implementation;
}

type EnvironmentsState = {
	environments: Environment[];
	environmentCatalogRevision: number;
	dockerInfoByEnvironmentID: Readonly<Record<string, DockerInfo>>;
	unavailableEnvironmentIDs: ReadonlySet<string>;
	dockerInformationRevision: number;
	isLoading: boolean;
	hasLoaded: boolean;
	errorMessage: string | undefined;
	environmentFilters: Readonly<Record<string, readonly string[]>>;

	configure: (client: ArcaneClient | undefined) => void;
	setVisible: (visible: boolean, consumer: string) => void;
	load: (options?: { refresh?: boolean; loadsEnvironmentDetails?: boolean }) => Promise<void>;
	refreshDockerInformationFor: (
		environmentID: string,
		client: ArcaneClient | undefined
	) => Promise<void>;
	refreshDockerInformation: (client: ArcaneClient | undefined, restart?: boolean) => Promise<void>;
	refreshActionItems: (client: ArcaneClient | undefined) => Promise<void>;
	actionItems: (environmentID: string) => ActionItems | undefined;
	prioritizeStats: (activeEnvironmentID: string) => void;
	enabledEnvironments: () => Environment[];
	environmentFilter: () => readonly string[];
	setEnvironmentFilter: (ids: readonly string[]) => void;
	toggleEnvironmentFilter: (id: string) => void;
	shownEnvironments: () => Environment[];
	displayName: (environmentID: EnvironmentID) => string | undefined;
	listEnvironments: (
		environmentID: EnvironmentID,
		allEnvironments: boolean,
		options?: { refresh?: boolean }
	) => Promise<ListEnvironment[]>;
	catalogError: (allEnvironments: boolean) => string | undefined;
};

export const useEnvironmentsStore = create<EnvironmentsState>((set, get) => {
	let loadGeneration = 0;
	let clientIdentity: object | undefined;
	let dockerInformationTask: Promise<void> | undefined;
	let dockerInformationTaskID = 0;
	let actionItemsTask: Promise<void> | undefined;
	let actionItemsTaskID = 0;
	let hasStartedEnvironmentDetails = false;
	let loadWaiters: (() => void)[] = [];
	const visibleConsumers = new Set<string>();
	const dashboardStreamConsumers = new Set<string>();

	const resumeWaiters = () => {
		const waiters = loadWaiters;
		loadWaiters = [];
		for (const resume of waiters) resume();
	};

	const updateStreams = () => {
		if (visibleConsumers.size === 0 || clientIdentity === undefined) streams.stop();
		else streams.start({ dashboardStream: dashboardStreamConsumers.size > 0 });
	};

	const statsOrdered = (activeEnvironmentID: string): Environment[] => {
		const environments = get().environments;
		const index = environments.findIndex((e) => e.id === activeEnvironmentID);
		if (index < 0) return environments;
		const ordered = [...environments];
		const [active] = ordered.splice(index, 1);
		return active ? [active, ...ordered] : ordered;
	};

	const loadDockerInformation = async (client: ArcaneClient, identity: object, taskID: number) => {
		const enabled = get().environments.filter((e) => e.enabled);
		const enabledSet = new Set(enabled.map((e) => e.id));
		const offlineIDs = enabled.filter((e) => e.status.toLowerCase() === 'offline').map((e) => e.id);
		const offlineSet = new Set(offlineIDs);
		const infos = get().dockerInfoByEnvironmentID;
		const pruned = Object.fromEntries(
			Object.entries(infos).filter(([id]) => enabledSet.has(id) && !offlineSet.has(id))
		);
		const unavailable = new Set([
			...[...get().unavailableEnvironmentIDs].filter((id) => enabledSet.has(id)),
			...offlineIDs
		]);
		set({ dockerInfoByEnvironmentID: pruned, unavailableEnvironmentIDs: unavailable });

		await progressiveFanOut(
			enabled.filter((e) => !offlineSet.has(e.id)).map((e) => e.id),
			async (environmentID) => {
				const info = await boundedDirectResponse<DockerInfo>(
					client,
					client.rest.environmentPath(environmentID, 'system/docker/info'),
					{ maximumBytes: RemoteDataLimits.maximumInspectBytes, decode: DockerInfo.decode }
				).catch(() => undefined);
				return [environmentID, info] as const;
			},
			(batch) => {
				if (identity !== clientIdentity || taskID !== dockerInformationTaskID) return;
				const nextInfos = { ...get().dockerInfoByEnvironmentID };
				const nextUnavailable = new Set(get().unavailableEnvironmentIDs);
				for (const [environmentID, info] of batch) {
					if (info) {
						nextInfos[environmentID] = info;
						nextUnavailable.delete(environmentID);
					} else {
						delete nextInfos[environmentID];
						nextUnavailable.add(environmentID);
					}
				}
				set((s) => ({
					dockerInfoByEnvironmentID: nextInfos,
					unavailableEnvironmentIDs: nextUnavailable,
					dockerInformationRevision: s.dockerInformationRevision + 1
				}));
			}
		);
	};

	const startDockerInformationLoad = (client: ArcaneClient): Promise<void> => {
		const identity = client.transport;
		const taskID = ++dockerInformationTaskID;
		const task = loadDockerInformation(client, identity, taskID).finally(() => {
			if (dockerInformationTaskID === taskID) dockerInformationTask = undefined;
		});
		dockerInformationTask = task;
		return task;
	};

	const startActionItemsLoad = (refreshesSnapshots: boolean): Promise<void> => {
		const taskID = ++actionItemsTaskID;
		const task = (async () => {
			if (refreshesSnapshots || !streams.isStreaming()) await streams.refreshSnapshots();
		})().finally(() => {
			if (actionItemsTaskID === taskID) actionItemsTask = undefined;
		});
		actionItemsTask = task;
		return task;
	};

	const startEnvironmentDetails = (client: ArcaneClient, refreshesSnapshots = false) => {
		hasStartedEnvironmentDetails = true;
		void startDockerInformationLoad(client);
		void startActionItemsLoad(refreshesSnapshots);
	};

	const catalogJSON = (environment: Environment) =>
		JSON.stringify(environment, (key, value: unknown) =>
			runtimeEnvironmentFields.has(key) ? undefined : value
		);

	const sameEnvironments = (a: Environment[], b: Environment[]) =>
		a.length === b.length && a.every((env, i) => JSON.stringify(env) === JSON.stringify(b[i]));

	const sameCatalog = (a: Environment[], b: Environment[]) =>
		a.length === b.length &&
		a.every((env, i) => {
			const other = b[i];
			return other !== undefined && catalogJSON(env) === catalogJSON(other);
		});

	const apply = (
		environments: Environment[],
		activeEnvironmentID: string,
		server: string,
		forcesRevision: boolean
	) => {
		if (!forcesRevision) {
			const current = get().environments;
			if (sameEnvironments(environments, current)) return;
			if (sameCatalog(environments, current)) {
				set({ environments });
				return;
			}
		}
		useEnvironmentColorStore.getState().assignDefaults(
			server,
			environments.map((e) => e.id)
		);
		set((s) => ({ environments, environmentCatalogRevision: s.environmentCatalogRevision + 1 }));
		streams.reconcile(environments);
		get().prioritizeStats(activeEnvironmentID);
	};

	return {
		environments: [],
		environmentCatalogRevision: 0,
		dockerInfoByEnvironmentID: {},
		unavailableEnvironmentIDs: new Set(),
		dockerInformationRevision: 0,
		isLoading: false,
		hasLoaded: false,
		errorMessage: undefined,
		environmentFilters: parsedEnvironmentFilters(storage.json(Keys.environmentFilterByServer)),

		configure: (client) => {
			const identity = client?.transport;
			if (identity === clientIdentity) return;
			dockerInformationTask = undefined;
			dockerInformationTaskID += 1;
			actionItemsTask = undefined;
			actionItemsTaskID += 1;
			hasStartedEnvironmentDetails = false;
			loadGeneration += 1;
			resumeWaiters();
			clientIdentity = identity;
			streams.configure(client);
			set((s) => ({
				isLoading: false,
				environments: [],
				environmentCatalogRevision: s.environmentCatalogRevision + 1,
				dockerInfoByEnvironmentID: {},
				unavailableEnvironmentIDs: new Set(),
				dockerInformationRevision: s.dockerInformationRevision + 1,
				hasLoaded: false,
				errorMessage: undefined
			}));
			updateStreams();
		},

		setVisible: (visible, consumer) => {
			if (visible) {
				visibleConsumers.add(consumer);
				dashboardStreamConsumers.add(consumer);
			} else {
				visibleConsumers.delete(consumer);
				dashboardStreamConsumers.delete(consumer);
			}
			updateStreams();
		},

		load: async ({ refresh = false, loadsEnvironmentDetails = true } = {}) => {
			const manager = useClientManager.getState();
			get().configure(manager.client);
			const client = manager.client;
			const cached = cachedClient();
			if (!client || !cached) return;
			if (get().hasLoaded && !refresh) {
				if (loadsEnvironmentDetails && !hasStartedEnvironmentDetails)
					startEnvironmentDetails(client);
				return;
			}
			if (get().isLoading) {
				await new Promise<void>((resolve) => loadWaiters.push(resolve));
				if (loadsEnvironmentDetails && get().hasLoaded && !hasStartedEnvironmentDetails) {
					startEnvironmentDetails(client);
				}
				return;
			}
			const generation = loadGeneration;
			const session = manager.cacheSessionIdentity;
			const activeEnvironmentID = manager.activeEnvironmentID;
			const seeded =
				get().hasLoaded || refresh ? undefined : manager.takeBootstrapEnvironments(session);
			if (seeded) {
				set({ hasLoaded: true, errorMessage: undefined });
				apply(seeded, activeEnvironmentID, manager.serverURL, true);
				if (loadsEnvironmentDetails) startEnvironmentDetails(client, refresh);
				return;
			}
			set({ isLoading: true, ...(get().hasLoaded ? {} : { errorMessage: undefined }) });
			try {
				const loaded = await cached.getAllPagesGlobal<Environment>(
					'environments',
					async (start, limit, signal) => {
						const response = await client.withSignal(signal).environments.list({
							query: { start, limit, sortOrder: 'asc' }
						});
						return { items: response.data, pagination: response.pagination };
					}
				);
				if (
					generation !== loadGeneration ||
					session !== useClientManager.getState().cacheSessionIdentity
				)
					return;
				const isFirstLoad = !get().hasLoaded;
				set({ hasLoaded: true });
				apply(loaded, activeEnvironmentID, manager.serverURL, isFirstLoad);
				set({ errorMessage: undefined });
				if (loadsEnvironmentDetails) startEnvironmentDetails(client, refresh);
			} catch (error) {
				if (isCancellation(error)) return;
				if (
					generation !== loadGeneration ||
					session !== useClientManager.getState().cacheSessionIdentity
				)
					return;
				if (!get().hasLoaded) set({ errorMessage: friendlyErrorMessage(error) });
			} finally {
				if (generation === loadGeneration) {
					set({ isLoading: false });
					resumeWaiters();
				}
			}
		},

		refreshDockerInformationFor: async (environmentID, client) => {
			if (!client) return;
			const generation = loadGeneration;
			const identity = client.transport;
			if (identity !== clientIdentity) return;
			const [info] = await Promise.all([
				boundedDirectResponse<DockerInfo>(
					client,
					client.rest.environmentPath(environmentID, 'system/docker/info'),
					{
						maximumBytes: RemoteDataLimits.maximumInspectBytes,
						decode: DockerInfo.decode
					}
				).catch(() => undefined),
				streams.refreshSnapshots([environmentID])
			]);
			if (generation !== loadGeneration || identity !== clientIdentity) return;
			const infos = { ...get().dockerInfoByEnvironmentID };
			const unavailable = new Set(get().unavailableEnvironmentIDs);
			if (info) {
				infos[environmentID] = info;
				unavailable.delete(environmentID);
			} else {
				delete infos[environmentID];
				unavailable.add(environmentID);
			}
			set((s) => ({
				dockerInfoByEnvironmentID: infos,
				unavailableEnvironmentIDs: unavailable,
				dockerInformationRevision: s.dockerInformationRevision + 1
			}));
		},

		refreshDockerInformation: async (client, restart = false) => {
			if (!client) return;
			await ((!restart ? dockerInformationTask : undefined) ?? startDockerInformationLoad(client));
		},

		refreshActionItems: async (client) => {
			if (!client) return;
			await (actionItemsTask ?? startActionItemsLoad(true));
		},

		actionItems: (environmentID) => streams.actionItems(environmentID),

		prioritizeStats: (activeEnvironmentID) =>
			streams.prioritizeStats(statsOrdered(activeEnvironmentID)),

		enabledEnvironments: () => {
			const environments = get().environments;
			if (sortedEnabledSource !== environments) {
				sortedEnabledSource = environments;
				sortedEnabled = environments
					.filter((e) => e.enabled)
					.sort((a, b) =>
						nameCollator.compare(environmentDisplayName(a), environmentDisplayName(b))
					);
			}
			return [...sortedEnabled];
		},

		environmentFilter: () => {
			const origin = useClientManager.getState().serverOrigin();
			return (
				(origin === undefined ? undefined : get().environmentFilters[origin]) ?? noEnvironmentFilter
			);
		},

		setEnvironmentFilter: (ids) => {
			const origin = useClientManager.getState().serverOrigin();
			if (origin === undefined) return;
			const next = normalizedEnvironmentFilter(
				get()
					.enabledEnvironments()
					.map((e) => e.id),
				ids
			);
			const { [origin]: _previous, ...others } = get().environmentFilters;
			const filters = next.length === 0 ? others : { ...others, [origin]: next };
			storage.setJSON(Keys.environmentFilterByServer, filters);
			set({ environmentFilters: filters });
		},

		toggleEnvironmentFilter: (id) =>
			get().setEnvironmentFilter(toggledEnvironmentFilter(get().environmentFilter(), id)),

		shownEnvironments: () =>
			shownEnvironments(get().enabledEnvironments(), get().environmentFilter()),

		displayName: (environmentID) => {
			const environment = get().environments.find((e) => e.id === environmentID);
			return environment ? environmentDisplayName(environment) : undefined;
		},

		listEnvironments: async (environmentID, allEnvironments, { refresh = true } = {}) => {
			if (!allEnvironments) return [{ id: environmentID }];
			await get().load({ refresh: refresh && get().hasLoaded, loadsEnvironmentDetails: false });
			return get()
				.shownEnvironments()
				.map((e) => ({ id: e.id, name: environmentDisplayName(e) }));
		},

		catalogError: (allEnvironments) => {
			const { hasLoaded, errorMessage } = get();
			return allEnvironments && !hasLoaded ? errorMessage : undefined;
		}
	};
});

export function useEnvironmentName(environmentID: EnvironmentID) {
	const name = useEnvironmentsStore((s) => s.displayName(environmentID));
	const activeName = useClientManager((s) =>
		s.activeEnvironmentID === environmentID ? s.activeEnvironmentName : undefined
	);
	return name ?? activeName ?? `Agent ${environmentID}`;
}

export function useEnvironmentFilter(): readonly string[] {
	const origin = useClientManager((s) => s.serverOrigin());
	return useEnvironmentsStore(
		(s) => (origin === undefined ? undefined : s.environmentFilters[origin]) ?? noEnvironmentFilter
	);
}

export function useFilterableEnvironments(): ListEnvironment[] {
	const allEnvironments = useClientManager((s) => s.allEnvironmentsPreview);
	const enabled = useEnvironmentsStore(useShallow((s) => s.enabledEnvironments()));
	if (!allEnvironments || enabled.length < 2) return [];
	return enabled.map((e) => ({ id: e.id, name: environmentDisplayName(e) }));
}
