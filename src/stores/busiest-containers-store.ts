import { Directory, File, Paths } from 'expo-file-system';
import { create } from 'zustand';

import { deepEqual } from '@/core/deep-equal';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { ContainerListResponse } from '@/sdk/models/container/ContainerDetails';
import type { ContainerResourceSort } from '@/sdk/models/container/ContainerSummary';

import {
	busiestCacheFileName,
	decodeBusiestSnapshot,
	pruneRankings,
	topBusiest,
	type BusiestEntry,
	type BusiestRankings,
	type BusiestSnapshot
} from './busiest-containers-logic';
import { coalescedUpdates } from './coalesced-updates';

export const busiestRefreshIntervalMs = 5_000;
const perEnvironmentLimit = 5;
const responseCoalesceMs = 250;

const directory = () => new Directory(Paths.cache, 'BusiestContainers');

function load(cacheKey: string): BusiestSnapshot | undefined {
	try {
		const file = new File(directory(), busiestCacheFileName(cacheKey));
		if (!file.exists) return undefined;
		return decodeBusiestSnapshot(JSON.parse(file.textSync()));
	} catch {
		return undefined;
	}
}

async function persist(cacheKey: string, snapshot: BusiestSnapshot) {
	try {
		const dir = directory();
		if (!dir.exists) dir.create({ intermediates: true });
		const file = new File(dir, busiestCacheFileName(cacheKey));
		if (!file.exists) file.create();
		await file.write(JSON.stringify(snapshot));
	} catch {}
}

let pendingPersist: { cacheKey: string; snapshot: BusiestSnapshot } | undefined;
let isPersisting = false;

function schedulePersist(cacheKey: string, snapshot: BusiestSnapshot) {
	pendingPersist = { cacheKey, snapshot };
	if (isPersisting) return;
	isPersisting = true;
	void (async () => {
		while (pendingPersist) {
			const next = pendingPersist;
			pendingPersist = undefined;
			await persist(next.cacheKey, next.snapshot);
		}
		isPersisting = false;
	})();
}

type BusiestContainersState = {
	rankings: BusiestRankings;
	updatedAt: number | undefined;
	isLive: boolean;
	unsupported: ReadonlySet<string>;
	ranksNetwork: boolean;

	activate: (cacheKey: string) => void;
	top: (
		sort: ContainerResourceSort,
		limit: number,
		environments: readonly string[]
	) => BusiestEntry[];
	setRanksNetwork: (ranksNetwork: boolean) => void;
	supportsAny: (environments: readonly string[]) => boolean;
	refresh: (
		client: ArcaneClient,
		environments: readonly string[],
		signal?: AbortSignal
	) => Promise<void>;
	clearCache: () => void;
};

export const useBusiestContainersStore = create<BusiestContainersState>((set, get) => {
	let cacheKey: string | undefined;
	let persisted: BusiestRankings | undefined;

	const updates = coalescedUpdates<BusiestRankings>((pending) => {
		const current = get().rankings;
		let rankings = current;
		for (const transforms of pending.values())
			for (const transform of transforms) rankings = transform(rankings);
		set({ ...(rankings !== current ? { rankings } : {}), updatedAt: Date.now(), isLive: true });
	}, responseCoalesceMs);

	const apply = (
		response: ContainerListResponse,
		sort: ContainerResourceSort,
		environmentID: string
	) => {
		if (!response.resourceSortSupported) {
			if (sort === 'networkRate') return;
			updates.flush();
			const unsupported = new Set(get().unsupported);
			unsupported.add(environmentID);
			const rankings = Object.fromEntries(
				Object.entries(get().rankings).map(([key, byEnvironment]) => {
					const { [environmentID]: _removed, ...rest } = byEnvironment;
					return [key, rest];
				})
			);
			set({ unsupported, rankings });
			return;
		}
		const ranked = response.data.filter((c) => c.resourceSample !== undefined);
		updates.enqueue(`${sort}|${environmentID}`, (rankings) => {
			const existing = rankings[sort]?.[environmentID];
			return existing && deepEqual(existing, ranked)
				? rankings
				: { ...rankings, [sort]: { ...rankings[sort], [environmentID]: ranked } };
		});
	};

	return {
		rankings: {},
		updatedAt: undefined,
		isLive: false,
		unsupported: new Set(),
		ranksNetwork: false,

		activate: (key) => {
			if (key === cacheKey) return;
			cacheKey = key;
			updates.clear();
			const snapshot = load(key);
			set({
				rankings: snapshot?.rankings ?? {},
				updatedAt: snapshot?.updatedAt,
				isLive: false,
				unsupported: new Set()
			});
			persisted = get().rankings;
		},

		top: (sort, limit, environments) => topBusiest(get().rankings, sort, limit, environments),

		setRanksNetwork: (ranksNetwork) => {
			if (get().ranksNetwork !== ranksNetwork) set({ ranksNetwork });
		},

		supportsAny: (environments) => environments.some((id) => !get().unsupported.has(id)),

		refresh: async (client, environments, signal) => {
			const targets = environments.filter((id) => !get().unsupported.has(id));
			if (targets.length === 0) return;
			const key = cacheKey;
			const isStale = () => signal?.aborted === true || cacheKey !== key;
			const scoped = signal ? client.withSignal(signal) : client;
			const sorts: ContainerResourceSort[] = get().ranksNetwork
				? ['cpuUsage', 'memoryUsage', 'networkRate']
				: ['cpuUsage', 'memoryUsage'];
			await Promise.all(
				targets.flatMap((environmentID) =>
					sorts.map(async (sort) => {
						const response = await scoped.containers
							.list({
								envID: environmentID,
								query: { limit: perEnvironmentLimit, sortBy: sort, sortOrder: 'desc' },
								includeHidden: true
							})
							.catch(() => undefined);
						if (isStale() || !response) return;
						apply(response, sort, environmentID);
					})
				)
			);
			if (isStale()) return;
			updates.flush();
			const pruned = pruneRankings(get().rankings, new Set(environments));
			if (pruned !== get().rankings) set({ rankings: pruned });
			const { updatedAt, rankings } = get();
			if (cacheKey && updatedAt !== undefined && rankings !== persisted) {
				persisted = rankings;
				schedulePersist(cacheKey, { updatedAt, rankings });
			}
		},

		clearCache: () => {
			updates.clear();
			persisted = undefined;
			set({ rankings: {}, updatedAt: undefined, isLive: false });
			try {
				const dir = directory();
				if (dir.exists) dir.delete();
			} catch {}
		}
	};
});
