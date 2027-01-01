import { withoutPrefix } from '@/core/text';
import { deepEqual } from '@/core/deep-equal';
import { JSONValue } from '@/sdk/types/json';
import type { DashboardSnapshot, DashboardStreamErrorCode } from '@/sdk/models/dashboard';
import type { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { SystemStats } from '@/sdk/models/system/SystemStats';
import type { VersionInfo } from '@/sdk/models/version/VersionInfo';

export type DashboardEnvironmentState = {
	id: string;
	name: string;
	snapshot?: DashboardSnapshot;
	hasLoaded: boolean;
	loading: boolean;
	streamError: boolean;
	errorMessage?: string;
	errorCode?: DashboardStreamErrorCode;
};

export type DashboardStates = Readonly<Record<string, DashboardEnvironmentState>>;

export type AggregateCounts = {
	runningContainers: number;
	stoppedContainers: number;
	totalContainers: number;
	totalImages: number;
	imageUpdates: number;
};

export type AttentionSummary = {
	erroringEnvironmentIDs: ReadonlySet<string>;
	stoppedContainers: number;
	imageUpdates: number;
	expiringKeys: number;
	vulnerabilities: number;
	mostVulnerableEnvironmentID?: string;
	hasCriticalVulnerabilities: boolean;
	arcaneUpgradeCount?: number;
	arcaneUpgradeVersion?: string;
	arcaneUpgrades: readonly ArcaneUpgrade[];
};

export type ArcaneUpgrade = {
	environmentID: string;
	name: string;
	currentVersion?: string;
	newestVersion?: string;
};

const bareVersion = (value: string | undefined) =>
	withoutPrefix(value?.trim() ?? '', 'v') || undefined;

export function hasArcaneUpgrade(info: VersionInfo): boolean {
	if (!info.updateAvailable) return false;
	const newest = bareVersion(info.newestVersion);
	return !newest || newest !== bareVersion(info.currentVersion);
}

export const emptyAttention: AttentionSummary = {
	erroringEnvironmentIDs: new Set(),
	stoppedContainers: 0,
	imageUpdates: 0,
	expiringKeys: 0,
	vulnerabilities: 0,
	hasCriticalVulnerabilities: false,
	arcaneUpgrades: []
};

export function makeEnvironmentState(id: string, name: string): DashboardEnvironmentState {
	return { id, name, hasLoaded: false, loading: true, streamError: false };
}

export function streamDisplayName(environment: Pick<Environment, 'id' | 'name'>): string {
	const name = environment.name?.trim() ?? '';
	return name ? name : environment.id;
}

export function applySnapshot(
	states: DashboardStates,
	environmentID: string,
	snapshot: DashboardSnapshot
): DashboardStates {
	const state = states[environmentID];
	if (!state) return states;
	if (
		state.hasLoaded &&
		!state.loading &&
		!state.streamError &&
		deepEqual(state.snapshot, snapshot)
	)
		return states;
	return {
		...states,
		[environmentID]: {
			id: state.id,
			name: state.name,
			snapshot,
			hasLoaded: true,
			loading: false,
			streamError: false
		}
	};
}

export function applyError(
	states: DashboardStates,
	environmentID: string,
	message: string | undefined,
	code: DashboardStreamErrorCode | undefined
): DashboardStates {
	const state = states[environmentID];
	if (!state) return states;
	return {
		...states,
		[environmentID]: {
			id: state.id,
			name: state.name,
			hasLoaded: false,
			loading: false,
			streamError: true,
			errorMessage: message,
			errorCode: code
		}
	};
}

export function invalidateSnapshots(states: DashboardStates): DashboardStates {
	return Object.fromEntries(
		Object.entries(states).map(([id, state]) => [
			id,
			{ ...state, snapshot: undefined, hasLoaded: false, loading: true }
		])
	);
}

export function clearAllStreamErrors(states: DashboardStates): DashboardStates {
	if (!Object.values(states).some((state) => state.streamError)) return states;
	return Object.fromEntries(
		Object.entries(states).map(([id, state]) => [
			id,
			state.streamError
				? { ...state, streamError: false, errorMessage: undefined, errorCode: undefined }
				: state
		])
	);
}

export function reconcileStates(
	states: DashboardStates,
	environments: readonly Pick<Environment, 'id' | 'name' | 'enabled'>[]
): { states: DashboardStates; added: string[] } {
	const enabled = environments.filter((e) => e.enabled);
	const next: Record<string, DashboardEnvironmentState> = {};
	const added: string[] = [];
	for (const environment of enabled) {
		const displayName = streamDisplayName(environment);
		const existing = states[environment.id];
		if (existing) {
			next[environment.id] =
				existing.name === displayName ? existing : { ...existing, name: displayName };
		} else {
			next[environment.id] = makeEnvironmentState(environment.id, displayName);
			added.push(environment.id);
		}
	}
	return { states: next, added };
}

export function resolvedAggregate(states: DashboardStates): AggregateCounts | undefined {
	const values = Object.values(states);
	if (values.length === 0) return undefined;
	const counts: AggregateCounts = {
		runningContainers: 0,
		stoppedContainers: 0,
		totalContainers: 0,
		totalImages: 0,
		imageUpdates: 0
	};
	for (const state of values) {
		const snapshot = state.snapshot;
		if (!state.hasLoaded || !snapshot) return undefined;
		counts.runningContainers += snapshot.containers.counts.runningContainers;
		counts.stoppedContainers += snapshot.containers.counts.stoppedContainers;
		counts.totalContainers += snapshot.containers.counts.totalContainers;
		counts.totalImages += snapshot.imageUsageCounts.totalImages;
		counts.imageUpdates += snapshot.actionItems.items.reduce(
			(total, item) => (item.kind === 'image_updates' ? total + item.count : total),
			0
		);
	}
	return counts;
}

export function resolvedAttention(states: DashboardStates): AttentionSummary {
	const erroring = new Set<string>();
	const summary = { ...emptyAttention, erroringEnvironmentIDs: erroring } as {
		-readonly [K in keyof AttentionSummary]: AttentionSummary[K];
	};
	let upgradesLoaded = 0;
	let upgradesAvailable = 0;
	const upgradeVersions = new Set<string>();
	const upgrades: ArcaneUpgrade[] = [];
	let mostVulnerableCount = 0;
	for (const id of Object.keys(states).sort()) {
		const state = states[id];
		if (!state) continue;
		if (state.streamError) erroring.add(id);
		const snapshot = state.snapshot;
		if (!state.hasLoaded || !snapshot) continue;
		if (snapshot.versionInfo) {
			upgradesLoaded += 1;
			const info = snapshot.versionInfo;
			if (hasArcaneUpgrade(info)) {
				upgradesAvailable += 1;
				if (info.newestVersion) upgradeVersions.add(info.newestVersion);
				upgrades.push({
					environmentID: id,
					name: state.name,
					currentVersion: info.displayVersion || info.currentVersion,
					newestVersion: info.newestVersion
				});
			}
		}
		for (const item of snapshot.actionItems.items) {
			switch (item.kind) {
				case 'stopped_containers':
					summary.stoppedContainers += item.count;
					break;
				case 'image_updates':
					summary.imageUpdates += item.count;
					break;
				case 'expiring_keys':
					summary.expiringKeys += item.count;
					break;
				case 'actionable_vulnerabilities':
					summary.vulnerabilities += item.count;
					if (item.severity === 'critical') summary.hasCriticalVulnerabilities = true;
					if (item.count > mostVulnerableCount) {
						mostVulnerableCount = item.count;
						summary.mostVulnerableEnvironmentID = id;
					}
					break;
				default:
					break;
			}
		}
	}
	summary.arcaneUpgradeCount = upgradesLoaded > 0 ? upgradesAvailable : undefined;
	if (upgradeVersions.size === 1) summary.arcaneUpgradeVersion = [...upgradeVersions][0];
	summary.arcaneUpgrades = upgrades.sort((a, b) => a.name.localeCompare(b.name));
	return summary;
}

export function sameAggregate(
	a: AggregateCounts | undefined,
	b: AggregateCounts | undefined
): boolean {
	if (a === b) return true;
	if (!a || !b) return false;
	return (
		a.runningContainers === b.runningContainers &&
		a.stoppedContainers === b.stoppedContainers &&
		a.totalContainers === b.totalContainers &&
		a.totalImages === b.totalImages &&
		a.imageUpdates === b.imageUpdates
	);
}

export function sameAttention(a: AttentionSummary, b: AttentionSummary): boolean {
	return (
		a.stoppedContainers === b.stoppedContainers &&
		a.imageUpdates === b.imageUpdates &&
		a.expiringKeys === b.expiringKeys &&
		a.vulnerabilities === b.vulnerabilities &&
		a.mostVulnerableEnvironmentID === b.mostVulnerableEnvironmentID &&
		a.hasCriticalVulnerabilities === b.hasCriticalVulnerabilities &&
		a.arcaneUpgradeCount === b.arcaneUpgradeCount &&
		a.arcaneUpgradeVersion === b.arcaneUpgradeVersion &&
		a.arcaneUpgrades.length === b.arcaneUpgrades.length &&
		a.arcaneUpgrades.every((upgrade, index) => {
			const other = b.arcaneUpgrades[index];
			return (
				other !== undefined &&
				upgrade.environmentID === other.environmentID &&
				upgrade.name === other.name &&
				upgrade.currentVersion === other.currentVersion &&
				upgrade.newestVersion === other.newestVersion
			);
		}) &&
		a.erroringEnvironmentIDs.size === b.erroringEnvironmentIDs.size &&
		[...a.erroringEnvironmentIDs].every((id) => b.erroringEnvironmentIDs.has(id))
	);
}

export const StreamBackoff = {
	maxReconnectAttempts: 20,
	maxReconnectDelaySeconds: 15,
	stableConnectionSeconds: 5,
	idleRetrySeconds: 30
} as const;

export function nextReconnect(attempt: number): {
	delay: number;
	attempt: number;
	exhausted: boolean;
} {
	if (attempt >= StreamBackoff.maxReconnectAttempts) {
		return { delay: StreamBackoff.idleRetrySeconds, attempt, exhausted: true };
	}
	return {
		delay: Math.min(Math.pow(2, attempt), StreamBackoff.maxReconnectDelaySeconds),
		attempt: attempt + 1,
		exhausted: false
	};
}

export type SparklineSample = { timestamp: number; value: number };

export type StatsSeries = {
	cpu: SparklineSample[];
	memory: SparklineSample[];
	received: SparklineSample[];
	sent: SparklineSample[];
	latest?: SystemStats;
	error?: string;
};

export const emptySeries: StatsSeries = {
	cpu: [],
	memory: [],
	received: [],
	sent: []
};

export const statsWindowSize = 150;

const clampPercent = (value: number) => Math.min(Math.max(value, 0), 100);

const withinWindow = (samples: SparklineSample[]) =>
	samples.length > statsWindowSize ? samples.slice(samples.length - statsWindowSize) : samples;

function appendRate(
	samples: SparklineSample[],
	total: number | undefined,
	previousTotal: number | undefined,
	now: number,
	previousAt: number | undefined
): SparklineSample[] {
	if (total === undefined || previousTotal === undefined || previousAt === undefined)
		return samples;
	const seconds = (now - previousAt) / 1000;
	const value = (total - previousTotal) / seconds;
	return seconds > 0 && value >= 0 && Number.isFinite(value)
		? withinWindow([...samples, { timestamp: now, value }])
		: samples;
}

export function appendFrame(series: StatsSeries, frame: SystemStats, now: number): StatsSeries {
	const { latest } = series;
	const previousAt = series.cpu.at(-1)?.timestamp;
	const cpu = [
		...series.cpu,
		{ timestamp: now, value: clampPercent(SystemStatsDisplay.cpuPercent(frame)) }
	];
	const memoryPercent = SystemStatsDisplay.memoryPercent(frame);
	const memory =
		memoryPercent === undefined
			? series.memory
			: [...series.memory, { timestamp: now, value: clampPercent(memoryPercent) }];
	return {
		latest: frame,
		error: undefined,
		cpu: withinWindow(cpu),
		memory: withinWindow(memory),
		received: appendRate(
			series.received,
			frame.networkRxBytes,
			latest?.networkRxBytes,
			now,
			previousAt
		),
		sent: appendRate(series.sent, frame.networkTxBytes, latest?.networkTxBytes, now, previousAt)
	};
}

export const LiveStatsLimit = {
	preferenceKey: 'arcane.liveStatsEnvironmentLimit',
	all: 0,
	defaultValue: 8,
	choices: [4, 8, 16, 0] as const,
	maxStreams(stored: number | undefined): number {
		const limit = stored ?? LiveStatsLimit.defaultValue;
		return limit === LiveStatsLimit.all ? Number.MAX_SAFE_INTEGER : limit;
	},
	title(value: number): string {
		return value === LiveStatsLimit.all ? 'All' : String(value);
	}
} as const;

export const SystemStatsDisplay = {
	cpuPercent: (stats: SystemStats) => stats.cpuUsage,
	memoryUsageBytes: (stats: SystemStats) => stats.memoryUsage,
	memoryTotalBytes: (stats: SystemStats) => stats.memoryTotal,
	diskUsageBytes: (stats: SystemStats) => stats.diskUsage,
	diskTotalBytes: (stats: SystemStats) => stats.diskTotal,
	memoryPercent: (stats: SystemStats): number | undefined =>
		stats.memoryTotal > 0 ? (stats.memoryUsage / stats.memoryTotal) * 100 : undefined,
	diskPercent: (stats: SystemStats | undefined): number | undefined => {
		const used = stats?.diskUsage;
		const total = stats?.diskTotal;
		return used !== undefined && total !== undefined && total > 0
			? (used / total) * 100
			: undefined;
	}
} as const;

export const DockerCounts = {
	containers: (info: DockerInfo) => JSONValue.int64Value(info.info?.['Containers']) ?? 0,
	containersRunning: (info: DockerInfo) =>
		JSONValue.int64Value(info.info?.['ContainersRunning']) ?? 0,
	containersStopped: (info: DockerInfo) =>
		JSONValue.int64Value(info.info?.['ContainersStopped']) ?? 0,
	images: (info: DockerInfo) => JSONValue.int64Value(info.info?.['Images']) ?? 0,
	memTotal: (info: DockerInfo) => JSONValue.int64Value(info.info?.['MemTotal']),
	serverVersion: (info: DockerInfo) => JSONValue.stringValue(info.info?.['ServerVersion'])
} as const;

export function environmentIsOnline(environment: Pick<Environment, 'status'>): boolean {
	const lower = environment.status.toLowerCase();
	return lower === 'online' || lower === 'up';
}
