import type { ISODateString } from '../base/date';

export type MetricsRange = '1h' | '6h' | '24h' | '7d';

export const MetricsRange = {
	oneHour: '1h',
	sixHours: '6h',
	oneDay: '24h',
	sevenDays: '7d',
	allCases: ['1h', '6h', '24h', '7d'] as const satisfies readonly MetricsRange[]
} as const;

export type MetricsAlertMetric = 'cpu' | 'memory' | 'disk' | 'cpu_temperature' | (string & {});

export interface HostMetricPoint {
	timestamp: ISODateString;
	networkRxBytesPerSecond?: number;
	networkTxBytesPerSecond?: number;
	cpuTemperature?: number;
	memoryTemperature?: number;
	diskTemperature?: number;
	cpuPercent: number;
	memoryPercent: number;
	diskPercent: number;
	loadAverage1: number;
	loadAverage5: number;
	loadAverage15: number;
	memoryUsedBytes: number;
	memoryTotalBytes: number;
	diskUsedBytes: number;
	diskTotalBytes: number;
}

export interface ResourceMetricPoint {
	timestamp: ISODateString;
	networkRxBytesPerSecond?: number;
	networkTxBytesPerSecond?: number;
	blockReadBytesPerSecond?: number;
	blockWriteBytesPerSecond?: number;
	cpuPercent: number;
	memoryUsedBytes: number;
	memoryLimitBytes: number;
	containers: number;
}

export interface HostDiskUsage {
	mountpoint: string;
	device: string;
	fstype: string;
	usedBytes: number;
	totalBytes: number;
}

export interface MetricsHistory<T> {
	from: ISODateString;
	to: ISODateString;
	points: T[];
	bucketSeconds: number;
	sampleIntervalSeconds: number;
	enabled: boolean;
}

export interface HostMetricsHistory extends MetricsHistory<HostMetricPoint> {
	disks?: HostDiskUsage[];
}

export interface TemperatureSensor {
	key: string;
	temperature: number;
}

export interface HostTemperatures {
	cpuTemperature?: number;
	memoryTemperature?: number;
	diskTemperature?: number;
	sensors?: TemperatureSensor[];
}

function finite(value: unknown): number | undefined {
	return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function numberOr(value: unknown, fallback = 0): number {
	return finite(value) ?? fallback;
}

function record(raw: unknown): Record<string, unknown> {
	return raw !== null && typeof raw === 'object' && !Array.isArray(raw)
		? (raw as Record<string, unknown>)
		: {};
}

function list(raw: unknown): unknown[] {
	return Array.isArray(raw) ? raw : [];
}

function decodeHostPoint(raw: unknown): HostMetricPoint {
	const o = record(raw);
	return {
		timestamp: typeof o.timestamp === 'string' ? o.timestamp : '',
		networkRxBytesPerSecond: finite(o.networkRxBytesPerSecond),
		networkTxBytesPerSecond: finite(o.networkTxBytesPerSecond),
		cpuTemperature: finite(o.cpuTemperature),
		memoryTemperature: finite(o.memoryTemperature),
		diskTemperature: finite(o.diskTemperature),
		cpuPercent: numberOr(o.cpuPercent),
		memoryPercent: numberOr(o.memoryPercent),
		diskPercent: numberOr(o.diskPercent),
		loadAverage1: numberOr(o.loadAverage1),
		loadAverage5: numberOr(o.loadAverage5),
		loadAverage15: numberOr(o.loadAverage15),
		memoryUsedBytes: numberOr(o.memoryUsedBytes),
		memoryTotalBytes: numberOr(o.memoryTotalBytes),
		diskUsedBytes: numberOr(o.diskUsedBytes),
		diskTotalBytes: numberOr(o.diskTotalBytes)
	};
}

function decodeResourcePoint(raw: unknown): ResourceMetricPoint {
	const o = record(raw);
	return {
		timestamp: typeof o.timestamp === 'string' ? o.timestamp : '',
		networkRxBytesPerSecond: finite(o.networkRxBytesPerSecond),
		networkTxBytesPerSecond: finite(o.networkTxBytesPerSecond),
		blockReadBytesPerSecond: finite(o.blockReadBytesPerSecond),
		blockWriteBytesPerSecond: finite(o.blockWriteBytesPerSecond),
		cpuPercent: numberOr(o.cpuPercent),
		memoryUsedBytes: numberOr(o.memoryUsedBytes),
		memoryLimitBytes: numberOr(o.memoryLimitBytes),
		containers: numberOr(o.containers)
	};
}

function decodeDisk(raw: unknown): HostDiskUsage {
	const o = record(raw);
	return {
		mountpoint: typeof o.mountpoint === 'string' ? o.mountpoint : '',
		device: typeof o.device === 'string' ? o.device : '',
		fstype: typeof o.fstype === 'string' ? o.fstype : '',
		usedBytes: numberOr(o.usedBytes),
		totalBytes: numberOr(o.totalBytes)
	};
}

function decodeHistory<T>(raw: unknown, point: (raw: unknown) => T): MetricsHistory<T> {
	const o = record(raw);
	return {
		from: typeof o.from === 'string' ? o.from : '',
		to: typeof o.to === 'string' ? o.to : '',
		points: list(o.points).map(point),
		bucketSeconds: numberOr(o.bucketSeconds),
		sampleIntervalSeconds: numberOr(o.sampleIntervalSeconds),
		enabled: o.enabled === true
	};
}

export const HostMetricsHistory = {
	decode(this: void, raw: unknown): HostMetricsHistory {
		const history = decodeHistory(raw, decodeHostPoint);
		const disks = record(raw).disks;
		return Array.isArray(disks) ? { ...history, disks: disks.map(decodeDisk) } : history;
	}
} as const;

export const ResourceMetricsHistory = {
	decode(this: void, raw: unknown): MetricsHistory<ResourceMetricPoint> {
		return decodeHistory(raw, decodeResourcePoint);
	}
} as const;

export const HostTemperatures = {
	decode(this: void, raw: unknown): HostTemperatures {
		const o = record(raw);
		const sensors = list(o.sensors).flatMap((entry): TemperatureSensor[] => {
			const sensor = record(entry);
			const temperature = finite(sensor.temperature);
			return typeof sensor.key === 'string' && temperature !== undefined
				? [{ key: sensor.key, temperature }]
				: [];
		});
		return {
			cpuTemperature: finite(o.cpuTemperature),
			memoryTemperature: finite(o.memoryTemperature),
			diskTemperature: finite(o.diskTemperature),
			sensors: sensors.length > 0 ? sensors : undefined
		};
	},

	isEmpty(this: void, value: HostTemperatures): boolean {
		return (
			value.cpuTemperature === undefined &&
			value.memoryTemperature === undefined &&
			value.diskTemperature === undefined &&
			(value.sensors?.length ?? 0) === 0
		);
	}
} as const;
