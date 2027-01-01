import { formatBytes, measureBytes } from '@/core/byte-formatting';
import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import { statsAxisLabel, StatsText } from '@/features/containers/container-stats-frame';
import {
	formatTemperature,
	primaryTemperature,
	temperatureLevel,
	temperatureLevelTint
} from '@/features/metrics/host-metrics-logic';
import type { ImageUsageCounts } from '@/sdk/models/image/ImageSummary';
import type { ContainerStatusCounts } from '@/sdk/models/container/ContainerSummary';
import type { ProjectStatusCounts } from '@/sdk/models/project/Project';
import type { SystemStats } from '@/sdk/models/system/SystemStats';
import type { VulnerabilityRiskOverview } from '@/sdk/types/VulnerabilityRiskOverview';
import type { DashboardStates, SparklineSample } from '@/stores/dashboard-stream-logic';
import type { SystemColorName } from '@/theme/colors';
import type { LineChartProps } from '@/ui/charts/line-chart';
import { segmentTotal, type BarSegment } from '@/ui/charts/segmented-bar.types';
import type { GlanceValue } from '@/ui/components/glance-card.types';
import { severitySegments } from '@/ui/components/severity-bar.types';

import { usageWindowSeconds } from './dashboard-logic';
import type { ReclaimableResource } from './dashboard-overview-logic';

export type GlanceRow = {
	id: string;
	label: string;
	text: string;
	fraction: number;
	tint: string;
};

export type GlanceChart = Omit<LineChartProps, 'height'>;

export type GlanceWidget = {
	value?: GlanceValue;
	caption?: string;
	chart?: GlanceChart;
	bar?: BarSegment[];
	legend?: BarSegment[];
	rows?: GlanceRow[];
	isLoading?: boolean;
	message?: string;
};

export const loadingGlance: GlanceWidget = { isLoading: true };
export const messageGlance = (message: string): GlanceWidget => ({ message });

function segment(
	id: string,
	label: string,
	value: number,
	tint: SystemColorName,
	text = formatCount(value),
	opacity = 1
): BarSegment {
	return { id, label, value, text, tint, opacity };
}

function sumLoaded<Counts extends object>(
	states: DashboardStates,
	environmentIDs: readonly string[],
	read: (state: NonNullable<DashboardStates[string]['snapshot']>) => Counts | undefined
): { loaded: number } & Partial<Record<keyof Counts, number>> {
	const totals: Record<string, number> = { loaded: 0 };
	for (const id of environmentIDs) {
		const state = states[id];
		const counts = state?.hasLoaded && state.snapshot ? read(state.snapshot) : undefined;
		if (!counts) continue;
		totals['loaded'] = (totals['loaded'] ?? 0) + 1;
		for (const [key, value] of Object.entries(counts))
			if (typeof value === 'number') totals[key] = (totals[key] ?? 0) + value;
	}
	return totals as { loaded: number } & Partial<Record<keyof Counts, number>>;
}

export const containerTotals = (states: DashboardStates, environmentIDs: readonly string[]) =>
	sumLoaded<ContainerStatusCounts>(states, environmentIDs, (s) => s.containers.counts);

export const projectTotals = (states: DashboardStates, environmentIDs: readonly string[]) =>
	sumLoaded<ProjectStatusCounts>(states, environmentIDs, (s) => s.projectCounts);

export const imageTotals = (states: DashboardStates, environmentIDs: readonly string[]) =>
	sumLoaded<ImageUsageCounts>(states, environmentIDs, (s) => s.imageUsageCounts);

export type ContainerTotals = ReturnType<typeof containerTotals>;

export function containersGlance(
	totals: ContainerTotals,
	fallback: { running?: number; total?: number }
): GlanceWidget {
	const hasTotals = totals.loaded > 0;
	const running = hasTotals ? totals.runningContainers : fallback.running;
	const total = hasTotals ? totals.totalContainers : fallback.total;
	if (running === undefined || total === undefined) return loadingGlance;
	const unhealthy = Math.min(totals.unhealthyContainers ?? 0, running);
	return {
		value: { amount: formatCount(running) },
		caption: `of ${formatCount(total)} running`,
		bar: [
			segment('running', 'Running', running - unhealthy, 'green'),
			...(unhealthy > 0 ? [segment('unhealthy', 'Unhealthy', unhealthy, 'red')] : []),
			segment('stopped', 'Stopped', Math.max(total - running, 0), 'gray', undefined, 0.5)
		]
	};
}

export function projectsGlance(totals: ReturnType<typeof projectTotals>): GlanceWidget {
	if (totals.loaded === 0) return loadingGlance;
	const running = totals.runningProjects ?? 0;
	const stopped = totals.stoppedProjects ?? 0;
	const archived = totals.archivedProjects ?? 0;
	const active = Math.max((totals.totalProjects ?? 0) - archived, running + stopped);
	const other = active - running - stopped;
	return {
		value: { amount: formatCount(running) },
		caption: `of ${formatCount(active)} running`,
		bar: [
			segment('running', 'Running', running, 'green'),
			segment('stopped', 'Stopped', stopped, 'gray', undefined, 0.5),
			...(other > 0 ? [segment('other', 'Unknown', other, 'orange')] : []),
			...(archived > 0 ? [segment('archived', 'Archived', archived, 'brown')] : [])
		]
	};
}

export function imagesGlance(totals: ReturnType<typeof imageTotals>): GlanceWidget {
	if (totals.loaded === 0) return loadingGlance;
	return {
		value: measureBytes(totals.totalImageSize ?? 0),
		caption: `in ${pluralCount(totals.totalImages ?? 0, 'image')}`,
		bar: [
			segment('inUse', 'In Use', totals.imagesInuse ?? 0, 'purple'),
			segment('unused', 'Unused', totals.imagesUnused ?? 0, 'purple', undefined, 0.4)
		]
	};
}

const bucketMs = 2_000;
const staleMs = 15_000;

export type WeightedSeries = { samples: readonly SparklineSample[]; weight: number };

export function combinedSeries(
	series: readonly WeightedSeries[],
	mode: 'average' | 'sum'
): SparklineSample[] {
	const active = series.filter((entry) => entry.samples.length > 0);
	const [only] = active;
	if (!only) return [];
	if (active.length === 1) return [...only.samples];
	const buckets = new Set(
		active.flatMap((entry) =>
			entry.samples.map((sample) => Math.floor(sample.timestamp / bucketMs) * bucketMs)
		)
	);
	const cursors = active.map(() => 0);
	return [...buckets]
		.sort((a, b) => a - b)
		.map((timestamp) => {
			let total = 0;
			let weights = 0;
			active.forEach(({ samples, weight }, index) => {
				let cursor = cursors[index] ?? 0;
				while ((samples[cursor + 1]?.timestamp ?? Infinity) < timestamp + bucketMs) cursor += 1;
				cursors[index] = cursor;
				const sample = samples[cursor];
				const age = sample ? timestamp + bucketMs - sample.timestamp : 0;
				if (!sample || age <= 0 || age > staleMs) return;
				total += sample.value * (mode === 'average' ? weight : 1);
				weights += weight;
			});
			return { timestamp, value: mode === 'average' && weights > 0 ? total / weights : total };
		});
}

export type LiveAgent = {
	id: string;
	name: string;
	tint: string;
	stats: SystemStats;
	cpu: readonly SparklineSample[];
	memory: readonly SparklineSample[];
	received: readonly SparklineSample[];
	sent: readonly SparklineSample[];
};

const liveWindowMs = usageWindowSeconds * 1000;
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const share = (used: number, total: number) =>
	total > 0 ? Math.min(Math.max(used / total, 0), 1) : 0;
const percentText = (fraction: number) => `${Math.round(fraction * 100)}%`;

function agentRows(
	agents: readonly LiveAgent[],
	read: (agent: LiveAgent) => { fraction: number; text: string; tint?: string } | undefined
): GlanceRow[] | undefined {
	if (agents.length < 2) return undefined;
	return agents.flatMap((agent) => {
		const value = read(agent);
		return value
			? [
					{
						id: agent.id,
						label: agent.name,
						text: value.text,
						fraction: value.fraction,
						tint: value.tint ?? agent.tint
					}
				]
			: [];
	});
}

const minimumPercentPeak = 1;

export function percentDomain(lines: GlanceChart['lines']): GlanceChart['domain'] {
	const isIdle = lines.every((line) =>
		line.points.every((point) => point.value < minimumPercentPeak)
	);
	return isIdle ? [0, minimumPercentPeak] : 'zero';
}

function liveChart(
	label: string,
	unit: 'percent' | 'bytesPerSecond',
	lines: GlanceChart['lines']
): GlanceChart | undefined {
	if (lines.every((line) => line.points.length < 2)) return undefined;
	return {
		lines,
		domain: unit === 'percent' ? percentDomain(lines) : 'zero',
		formatTick: (value, step) => statsAxisLabel(value, step, unit),
		liveWindowMs,
		showsTime: true,
		label
	};
}

export function cpuGlance(agents: readonly LiveAgent[], tint: string): GlanceWidget {
	if (agents.length === 0) return loadingGlance;
	const cores = (agent: LiveAgent) => Math.max(agent.stats.cpuCount, 1);
	const allCores = sum(agents.map(cores));
	const used = sum(agents.map((agent) => agent.stats.cpuUsage * cores(agent))) / allCores;
	return {
		value: { amount: `${used.toFixed(1)}%` },
		caption: `of ${pluralCount(allCores, 'core')}`,
		chart: liveChart('CPU usage over time', 'percent', [
			{
				id: 'cpu',
				tint,
				points: combinedSeries(
					agents.map((agent) => ({ samples: agent.cpu, weight: cores(agent) })),
					'average'
				)
			}
		]),
		rows: agentRows(agents, (agent) => ({
			fraction: share(agent.stats.cpuUsage, 100),
			text: percentText(share(agent.stats.cpuUsage, 100))
		}))
	};
}

function capacity(used: number, total: number, tint: SystemColorName): GlanceWidget {
	return {
		value: measureBytes(used),
		caption: `of ${formatBytes(total)}`,
		bar: [
			segment('used', 'Used', used, tint, formatBytes(used)),
			segment('free', 'Free', Math.max(total - used, 0), 'gray', formatBytes(total - used), 0.35)
		]
	};
}

export function memoryGlance(agents: readonly LiveAgent[], tint: string): GlanceWidget {
	if (agents.length === 0) return loadingGlance;
	const measured = agents.filter((agent) => agent.stats.memoryTotal > 0);
	if (measured.length === 0) return messageGlance('Unavailable');
	return {
		...capacity(
			sum(measured.map((agent) => agent.stats.memoryUsage)),
			sum(measured.map((agent) => agent.stats.memoryTotal)),
			'purple'
		),
		chart: liveChart('Memory usage over time', 'percent', [
			{
				id: 'memory',
				tint,
				points: combinedSeries(
					measured.map((agent) => ({ samples: agent.memory, weight: agent.stats.memoryTotal })),
					'average'
				)
			}
		]),
		rows: agentRows(measured, (agent) => {
			const fraction = share(agent.stats.memoryUsage, agent.stats.memoryTotal);
			return { fraction, text: percentText(fraction) };
		})
	};
}

export function diskGlance(agents: readonly LiveAgent[], warning: string): GlanceWidget {
	if (agents.length === 0) return loadingGlance;
	const measured = agents.filter((agent) => (agent.stats.diskTotal ?? 0) > 0);
	if (measured.length === 0) return messageGlance('Unavailable');
	return {
		...capacity(
			sum(measured.map((agent) => agent.stats.diskUsage ?? 0)),
			sum(measured.map((agent) => agent.stats.diskTotal ?? 0)),
			'teal'
		),
		rows: agentRows(measured, (agent) => {
			const fraction = share(agent.stats.diskUsage ?? 0, agent.stats.diskTotal ?? 0);
			return {
				fraction,
				text: percentText(fraction),
				...(fraction >= 0.9 ? { tint: warning } : {})
			};
		})
	};
}

const rateValue = (bytesPerSecond: number): GlanceValue => {
	const { amount, unit } = measureBytes(Math.trunc(bytesPerSecond));
	return { amount, unit: `${unit}/s` };
};

export function networkGlance(
	agents: readonly LiveAgent[],
	tints: { received: string; sent: string }
): GlanceWidget {
	const combine = (read: (agent: LiveAgent) => readonly SparklineSample[]) =>
		combinedSeries(
			agents.map((agent) => ({ samples: read(agent), weight: 1 })),
			'sum'
		);
	const received = combine((agent) => agent.received);
	const sent = combine((agent) => agent.sent);
	const down = received.at(-1)?.value;
	const up = sent.at(-1)?.value;
	if (down === undefined || up === undefined) return loadingGlance;
	return {
		value: rateValue(down + up),
		chart: liveChart('Network traffic over time', 'bytesPerSecond', [
			{ id: 'received', tint: tints.received, points: received },
			{ id: 'sent', tint: tints.sent, points: sent }
		]),
		legend: [
			segment('received', 'Received', down, 'green', StatsText.rate(down)),
			segment('sent', 'Sent', up, 'orange', StatsText.rate(up))
		]
	};
}

export function temperatureGlance(
	agents: readonly LiveAgent[],
	tintFor: (name: SystemColorName) => string
): GlanceWidget {
	if (agents.length === 0) return loadingGlance;
	const readings = agents
		.flatMap((agent) => {
			const reading = primaryTemperature(agent.stats);
			return reading ? [{ agent, ...reading }] : [];
		})
		.sort((a, b) => b.value - a.value);
	const [hottest] = readings;
	if (!hottest) return messageGlance('No temperature sensors');
	const shown = agents.length > 1 ? hottest.agent.name : hottest.title;
	return {
		value: { amount: String(Math.round(hottest.value)), unit: '°C' },
		caption: shown,
		rows: readings.map(({ agent, title, value }) => ({
			id: agent.id,
			label: agents.length > 1 ? agent.name : title,
			text: formatTemperature(value),
			fraction: share(value, 100),
			tint: tintFor(temperatureLevelTint[temperatureLevel(value)])
		}))
	};
}

export function vulnerabilitiesGlance(
	overview: VulnerabilityRiskOverview | undefined
): GlanceWidget {
	if (!overview || overview.drivers.imagesScanned === 0) return messageGlance('No scan');
	const { segments } = severitySegments(overview.summary);
	const bar = segments
		.map((part) => ({
			...part,
			label: part.id === 'medium' ? 'Medium' : part.id === 'unknown' ? 'Unknown' : part.label,
			text: formatCount(part.value)
		}))
		.filter((part) => part.id !== 'unknown' || part.value > 0);
	return {
		value: { amount: formatCount(segmentTotal(bar)) },
		caption: `in ${pluralCount(overview.drivers.imagesScanned, 'image')}`,
		bar
	};
}

const resourceTints: Record<ReclaimableResource['key'], { label: string; tint: SystemColorName }> =
	{
		images: { label: 'Images', tint: 'purple' },
		buildCache: { label: 'Build Cache', tint: 'orange' },
		volumes: { label: 'Volumes', tint: 'teal' },
		containers: { label: 'Containers', tint: 'blue' }
	};

export function reclaimableGlance(reclaimable: {
	total: number;
	resources: readonly ReclaimableResource[];
	topEnvironments: readonly { name: string; tint: string; id: string; bytes: number }[];
	environmentCount: number;
}): GlanceWidget {
	const { total, resources, topEnvironments, environmentCount } = reclaimable;
	return {
		value: measureBytes(total),
		caption: 'reclaimable',
		bar: resources.map(({ key, total: bytes }) =>
			segment(key, resourceTints[key].label, bytes, resourceTints[key].tint, formatBytes(bytes))
		),
		rows:
			environmentCount > 1
				? topEnvironments.map((entry) => ({
						id: entry.id,
						label: entry.name,
						text: formatBytes(entry.bytes),
						fraction: share(entry.bytes, total),
						tint: entry.tint
					}))
				: undefined
	};
}
