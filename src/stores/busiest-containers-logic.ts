import { isLetterOrNumber } from '@/core/text';

import type {
	ContainerResourceSample,
	ContainerResourceSort,
	ContainerSummary
} from '@/sdk/models/container/ContainerSummary';

export type BusiestRankings = Readonly<
	Record<string, Readonly<Record<string, ContainerSummary[]>>>
>;

export type BusiestSnapshot = { updatedAt: number; rankings: BusiestRankings };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isRankings(value: unknown): value is BusiestRankings {
	return (
		isRecord(value) &&
		Object.values(value).every(
			(byEnvironment) =>
				isRecord(byEnvironment) &&
				Object.values(byEnvironment).every(
					(containers) =>
						Array.isArray(containers) &&
						containers.every((container) => isRecord(container) && typeof container.id === 'string')
				)
		)
	);
}

export function decodeBusiestSnapshot(raw: unknown): BusiestSnapshot | undefined {
	if (!isRecord(raw) || typeof raw.updatedAt !== 'number' || !isRankings(raw.rankings))
		return undefined;
	return { updatedAt: raw.updatedAt, rankings: raw.rankings };
}

export type BusiestEntry = {
	environmentID: string;
	container: ContainerSummary;
	sample: ContainerResourceSample;
	id: string;
};

export const sampleNetworkRate = (
	sample: Pick<ContainerResourceSample, 'networkRxBytesPerSecond' | 'networkTxBytesPerSecond'>
) => (sample.networkRxBytesPerSecond ?? 0) + (sample.networkTxBytesPerSecond ?? 0);

export function topBusiest(
	rankings: BusiestRankings,
	sort: ContainerResourceSort,
	limit: number,
	environments: readonly string[]
): BusiestEntry[] {
	const byEnvironment = rankings[sort] ?? {};
	const entries = environments.flatMap((environmentID) =>
		(byEnvironment[environmentID] ?? []).flatMap((container) =>
			container.resourceSample
				? [
						{
							environmentID,
							container,
							sample: container.resourceSample,
							id: `${environmentID}/${container.id}`
						}
					]
				: []
		)
	);
	const value = (sample: ContainerResourceSample) =>
		sort === 'cpuUsage'
			? (sample.cpuPercent ?? -1)
			: sort === 'memoryUsage'
				? sample.memoryUsageBytes
				: sampleNetworkRate(sample);
	return entries
		.map((entry, index) => ({ entry, index }))
		.sort((a, b) => value(b.entry.sample) - value(a.entry.sample) || a.index - b.index)
		.slice(0, limit)
		.map(({ entry }) => entry);
}

export function pruneRankings(
	rankings: BusiestRankings,
	current: ReadonlySet<string>
): BusiestRankings {
	const stale = Object.values(rankings).some((byEnvironment) =>
		Object.keys(byEnvironment).some((id) => !current.has(id))
	);
	if (!stale) return rankings;
	return Object.fromEntries(
		Object.entries(rankings).map(([sort, byEnvironment]) => [
			sort,
			Object.fromEntries(Object.entries(byEnvironment).filter(([id]) => current.has(id)))
		])
	);
}

export function busiestCacheFileName(cacheKey: string): string {
	return `${Array.from(cacheKey)
		.map((c) => (isLetterOrNumber(c) ? c : '_'))
		.join('')}.json`;
}
