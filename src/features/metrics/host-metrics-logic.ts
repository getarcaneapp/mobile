import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type {
	HostDiskUsage,
	HostMetricPoint,
	HostTemperatures,
	ResourceMetricPoint,
	MetricsRange
} from '@/sdk/models/metrics/Metrics';
import type { SystemStats } from '@/sdk/models/system/SystemStats';
import type { SystemColorName } from '@/theme/colors';

import { StatsText, type StatsAxisUnit } from '@/features/containers/container-stats-frame';

export const metricsRangeOptions: { value: MetricsRange; title: string }[] = [
	{ value: '1h', title: '1H' },
	{ value: '6h', title: '6H' },
	{ value: '24h', title: '24H' },
	{ value: '7d', title: '7D' }
];

export const metricsRangeTitle: Record<MetricsRange, string> = {
	'1h': 'Last Hour',
	'6h': 'Last 6 Hours',
	'24h': 'Last 24 Hours',
	'7d': 'Last 7 Days'
};

export function isUnsupportedMetricsError(error: unknown): boolean {
	return isArcaneError(error, 'notFound') || isArcaneError(error, 'forbidden');
}

export type TemperatureLevel = 'normal' | 'warning' | 'critical';

export function temperatureLevel(celsius: number): TemperatureLevel {
	if (celsius >= 80) return 'critical';
	if (celsius >= 65) return 'warning';
	return 'normal';
}

export const temperatureLevelTint: Record<TemperatureLevel, SystemColorName> = {
	normal: 'green',
	warning: 'orange',
	critical: 'red'
};

export function formatTemperature(celsius: number | undefined): string {
	return celsius === undefined || !Number.isFinite(celsius) ? '—' : `${Math.round(celsius)}°C`;
}

type TemperatureFields = Pick<
	SystemStats,
	'cpuTemperature' | 'memoryTemperature' | 'diskTemperature'
>;

export function primaryTemperature(
	stats: TemperatureFields | undefined
): { title: string; value: number } | undefined {
	if (!stats) return undefined;
	if (stats.cpuTemperature !== undefined) return { title: 'CPU', value: stats.cpuTemperature };
	if (stats.diskTemperature !== undefined) return { title: 'Disk', value: stats.diskTemperature };
	if (stats.memoryTemperature !== undefined)
		return { title: 'Memory', value: stats.memoryTemperature };
	return undefined;
}

export type TemperatureRow = { id: string; label: string; value: string; level: TemperatureLevel };

const temperatureRow = (id: string, label: string, celsius: number): TemperatureRow => ({
	id,
	label,
	value: formatTemperature(celsius),
	level: temperatureLevel(celsius)
});

export function temperatureRows(temperatures: HostTemperatures | undefined): TemperatureRow[] {
	if (!temperatures) return [];
	const rows: TemperatureRow[] = [];
	if (temperatures.cpuTemperature !== undefined)
		rows.push(temperatureRow('cpu', 'CPU', temperatures.cpuTemperature));
	if (temperatures.memoryTemperature !== undefined)
		rows.push(temperatureRow('memory', 'Memory', temperatures.memoryTemperature));
	if (temperatures.diskTemperature !== undefined)
		rows.push(temperatureRow('disk', 'Disk', temperatures.diskTemperature));
	const sensors = [...(temperatures.sensors ?? [])].sort((a, b) => a.key.localeCompare(b.key));
	for (const sensor of sensors)
		rows.push(temperatureRow(`sensor:${sensor.key}`, sensor.key, sensor.temperature));
	return rows;
}

export type MetricsChartSeries = { name: string; tint: SystemColorName; values: number[] };

export type MetricsChart = {
	id: string;
	title: string;
	systemImage: string;
	unit: StatsAxisUnit;
	series: MetricsChartSeries[];
	latest: string;
	summary: string;
	filled: boolean;
};

export function seriesSummary(
	values: readonly number[]
): { latest: number; average: number; peak: number } | undefined {
	let latest: number | undefined;
	let total = 0;
	let count = 0;
	let peak = -Infinity;
	for (const value of values) {
		if (!Number.isFinite(value)) continue;
		latest = value;
		total += value;
		count += 1;
		peak = Math.max(peak, value);
	}
	return latest === undefined ? undefined : { latest, average: total / count, peak };
}

const loadText = (value: number) => value.toFixed(2);

function seriesText(values: readonly number[], format: (value: number) => string) {
	const stats = seriesSummary(values);
	return {
		latest: stats ? format(stats.latest) : '—',
		summary: stats ? `Avg ${format(stats.average)} · Peak ${format(stats.peak)}` : ''
	};
}

function percentChart(
	id: string,
	title: string,
	systemImage: string,
	tint: SystemColorName,
	values: number[]
): MetricsChart {
	return {
		id,
		title,
		systemImage,
		unit: 'percent',
		series: [{ name: title, tint, values }],
		...seriesText(values, StatsText.percent),
		filled: true
	};
}

function temperatureChart(points: readonly HostMetricPoint[]): MetricsChart | undefined {
	const candidates: {
		name: string;
		tint: SystemColorName;
		pick: (p: HostMetricPoint) => number | undefined;
	}[] = [
		{ name: 'CPU', tint: 'blue', pick: (p) => p.cpuTemperature },
		{ name: 'Memory', tint: 'purple', pick: (p) => p.memoryTemperature },
		{ name: 'Disk', tint: 'teal', pick: (p) => p.diskTemperature }
	];
	let peak = -Infinity;
	const series = candidates.flatMap((candidate): MetricsChartSeries[] => {
		if (!points.some((point) => candidate.pick(point) !== undefined)) return [];
		let last = 0;
		const values = points.map((point) => {
			const value = candidate.pick(point);
			if (value !== undefined) last = value;
			if (Number.isFinite(last)) peak = Math.max(peak, last);
			return last;
		});
		return [{ name: candidate.name, tint: candidate.tint, values }];
	});
	const first = series[0];
	if (!first) return undefined;
	return {
		id: 'temperature',
		title: 'Temperature',
		systemImage: 'thermometer.medium',
		unit: 'celsius',
		series,
		latest: formatTemperature(first.values.findLast(Number.isFinite)),
		summary: `Peak ${formatTemperature(peak)}`,
		filled: false
	};
}

function rateChart(
	id: string,
	title: string,
	systemImage: string,
	first: string,
	second: string,
	rx: number[],
	tx: number[]
): MetricsChart {
	const received = seriesText(rx, (value) => StatsText.rate(value));
	return {
		id,
		title,
		systemImage,
		unit: 'bytesPerSecond',
		series: [
			{ name: first, tint: 'green', values: rx },
			{ name: second, tint: 'orange', values: tx }
		],
		latest: `↓ ${received.latest}  ↑ ${StatsText.rate(tx.findLast(Number.isFinite))}`,
		summary: received.summary ? `${first} ${received.summary}` : '',
		filled: false
	};
}

export function projectMetricCharts(points: readonly ResourceMetricPoint[]): MetricsChart[] {
	const memory = points.map((point) => point.memoryUsedBytes);
	const charts: MetricsChart[] = [
		percentChart(
			'cpu',
			'CPU',
			'cpu',
			'blue',
			points.map((point) => point.cpuPercent)
		),
		{
			id: 'memory',
			title: 'Memory',
			systemImage: 'memorychip',
			unit: 'bytes',
			series: [{ name: 'Memory', tint: 'purple', values: memory }],
			...seriesText(memory, StatsText.memory),
			filled: true
		}
	];
	if (
		points.some(
			(point) =>
				point.networkRxBytesPerSecond !== undefined || point.networkTxBytesPerSecond !== undefined
		)
	)
		charts.push(
			rateChart(
				'network',
				'Network',
				'network',
				'In',
				'Out',
				points.map((point) => point.networkRxBytesPerSecond ?? 0),
				points.map((point) => point.networkTxBytesPerSecond ?? 0)
			)
		);
	if (
		points.some(
			(point) =>
				point.blockReadBytesPerSecond !== undefined || point.blockWriteBytesPerSecond !== undefined
		)
	)
		charts.push(
			rateChart(
				'disk',
				'Disk I/O',
				'internaldrive',
				'Read',
				'Write',
				points.map((point) => point.blockReadBytesPerSecond ?? 0),
				points.map((point) => point.blockWriteBytesPerSecond ?? 0)
			)
		);
	return charts;
}

export type HostMetricsView = 'summary' | 'detail';

export function hostMetricCharts(
	points: readonly HostMetricPoint[],
	view: HostMetricsView = 'detail'
): MetricsChart[] {
	const cpu = points.map((p) => p.cpuPercent);
	const memory = points.map((p) => p.memoryPercent);
	const charts = [
		percentChart('cpu', 'CPU', 'cpu', 'blue', cpu),
		percentChart('memory', 'Memory', 'memorychip', 'purple', memory)
	];
	if (view === 'summary') return charts;
	const disk = points.map((p) => p.diskPercent);
	const rx = points.map((p) => p.networkRxBytesPerSecond ?? 0);
	const tx = points.map((p) => p.networkTxBytesPerSecond ?? 0);
	const load1 = points.map((p) => p.loadAverage1);
	charts.push(percentChart('disk', 'Disk', 'internaldrive', 'teal', disk));
	const temperature = temperatureChart(points);
	if (temperature) charts.push(temperature);
	charts.push(rateChart('network', 'Network', 'network', 'In', 'Out', rx, tx), {
		id: 'load',
		title: 'Load Average',
		systemImage: 'gauge.with.dots.needle.33percent',
		unit: 'number',
		series: [
			{ name: '1m', tint: 'green', values: load1 },
			{ name: '5m', tint: 'blue', values: points.map((p) => p.loadAverage5) },
			{ name: '15m', tint: 'orange', values: points.map((p) => p.loadAverage15) }
		],
		...seriesText(load1, loadText),
		filled: false
	});
	return charts;
}

export type DiskRow = { id: string; title: string; detail: string; percent: number };

export function diskRows(disks: readonly HostDiskUsage[] | undefined): DiskRow[] {
	return (disks ?? []).map((disk) => ({
		id: `${disk.mountpoint}|${disk.device}`,
		title: disk.mountpoint || disk.device,
		detail: `${StatsText.memory(disk.usedBytes)} of ${StatsText.memory(disk.totalBytes)}`,
		percent: disk.totalBytes > 0 ? Math.min((disk.usedBytes / disk.totalBytes) * 100, 100) : 0
	}));
}

export function hasHistory(history: { enabled: boolean; pointCount: number } | undefined) {
	return history !== undefined && (history.enabled || history.pointCount > 0);
}
