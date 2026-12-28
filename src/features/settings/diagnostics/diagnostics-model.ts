import { formattedISO8601 } from '@/core/date-formatting';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { arcaneTimestampMs } from '@/sdk/models/base/date';
import {
	GoroutineProfile,
	type ActorTypeInfo,
	type DiagnosticsGC,
	type DiagnosticsMemory,
	type DiagnosticsRuntime,
	type DiagnosticsSnapshot,
	type DiagnosticsWebSocketCounts,
	type GoroutineGroup,
	type ServerLogEntry
} from '@/sdk/models/diagnostics/Diagnostics';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import type { SystemColorName } from '@/theme/colors';

export const diagnosticsSections = {
	memory: { title: 'Memory', systemImage: 'memorychip', tint: 'indigo' },
	gc: { title: 'GC Pauses', systemImage: 'timer', tint: 'orange' },
	goroutines: { title: 'Goroutines', systemImage: 'square.stack.3d.up.fill', tint: 'teal' },
	connections: {
		title: 'Connections',
		systemImage: 'dot.radiowaves.left.and.right',
		tint: 'green'
	},
	actors: { title: 'Actors', systemImage: 'server.rack', tint: 'purple' },
	logs: { title: 'Server Logs', systemImage: 'text.alignleft', tint: 'blue' }
} as const satisfies Record<string, { title: string; systemImage: string; tint: SystemColorName }>;

export type DiagnosticsSection = keyof typeof diagnosticsSections;

export function diagnosticsSection(value: string | undefined): DiagnosticsSection {
	return value !== undefined && Object.hasOwn(diagnosticsSections, value)
		? (value as DiagnosticsSection)
		: 'memory';
}

export type DiagnosticsStatus = 'connecting' | 'live' | 'paused' | 'reconnecting';

export const diagnosticsStatusStyle: Record<
	DiagnosticsStatus,
	{ title: string; tint: SystemColorName }
> = {
	connecting: { title: 'Connecting', tint: 'gray' },
	live: { title: 'Live', tint: 'green' },
	paused: { title: 'Paused', tint: 'gray' },
	reconnecting: { title: 'Reconnecting', tint: 'orange' }
};

export type DiagnosticRow = { label: string; value: string };

const countFormatter = new Intl.NumberFormat();

export function formatCount(value: number): string {
	return countFormatter.format(value);
}

export function formatBytes(value: number): string {
	return value > 0 ? formatFileBytes(value) : '0 B';
}

export function formatUptime(totalSeconds: number): string {
	const seconds = Math.max(0, Math.floor(totalSeconds));
	if (seconds < 60) return `${seconds}s`;
	const days = Math.floor(seconds / 86_400);
	const hours = Math.floor((seconds % 86_400) / 3_600);
	const minutes = Math.floor((seconds % 3_600) / 60);
	if (days > 0) return `${days}d ${hours}h`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	return `${minutes}m ${seconds % 60}s`;
}

export function formatPauseNs(nanoseconds: number): string {
	const milliseconds = nanoseconds / 1e6;
	return milliseconds < 1
		? `${(nanoseconds / 1e3).toFixed(0)} µs`
		: `${milliseconds.toFixed(2)} ms`;
}

export function formatDiagnosticTime(value: string | undefined): string {
	if (!value || value.startsWith('0001-01-01')) return '—';
	return formattedISO8601(value, 'abbreviated', 'standard');
}

export type Measurement = { amount: string; unit: string };

function splitMeasurement(text: string): Measurement {
	const space = text.lastIndexOf(' ');
	return space < 0
		? { amount: text, unit: '' }
		: { amount: text.slice(0, space), unit: text.slice(space + 1) };
}

export function measureBytes(value: number): Measurement {
	return splitMeasurement(formatBytes(value));
}

export function measurePause(nanoseconds: number | undefined): Measurement {
	return nanoseconds === undefined
		? { amount: '—', unit: '' }
		: splitMeasurement(formatPauseNs(nanoseconds));
}

export type DiagnosticsSample = { at: number; heapInUse: number; goroutines: number };

export type LivePoint = { at: number; value: number };

export const liveWindowMs = 60_000;
const minimumWindowMs = 6_000;
const liveOverlapMs = 5_000;

export function diagnosticsSample(snapshot: DiagnosticsSnapshot, now: number): DiagnosticsSample {
	return {
		at: arcaneTimestampMs(snapshot.timestamp) ?? now,
		heapInUse: snapshot.memory.heapInuse,
		goroutines: snapshot.runtime.goroutines
	};
}

export function appendSample(
	history: readonly DiagnosticsSample[],
	sample: DiagnosticsSample
): readonly DiagnosticsSample[] {
	const last = history.at(-1);
	if (last && sample.at === last.at) return history;
	if (last && sample.at < last.at) return [sample];
	const oldest = sample.at - liveWindowMs - liveOverlapMs;
	return [...history.filter((entry) => entry.at >= oldest), sample];
}

export type LiveWindow = { start: number; length: number };

export function liveWindow(points: readonly LivePoint[]): LiveWindow {
	const end = points.at(-1)?.at ?? 0;
	const elapsed = end - (points[0]?.at ?? end);
	const length = Math.min(Math.max(elapsed, minimumWindowMs), liveWindowMs);
	return { start: end - length, length };
}

export type ChartScale = { low: number; high: number; ticks: number[] };

function niceStep(rough: number): number {
	const magnitude = 10 ** Math.floor(Math.log10(rough));
	return (
		[1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((step) => step >= rough) ??
		10 * magnitude
	);
}

export function chartScale(values: readonly number[]): ChartScale {
	if (values.length === 0) return { low: 0, high: 1, ticks: [0, 1] };
	const smallest = values.reduce((low, value) => Math.min(low, value));
	const largest = values.reduce((high, value) => Math.max(high, value));
	const span = Math.max(largest - smallest, largest * 0.1, 1);
	const middle = (smallest + largest) / 2;
	const step = niceStep((span * 1.3) / 3);
	const first = Math.max(0, Math.floor((middle - span * 0.65) / step));
	const last = Math.max(first + 1, Math.ceil((middle + span * 0.65) / step));
	const ticks = Array.from({ length: last - first + 1 }, (_, index) =>
		Number(((first + index) * step).toPrecision(12))
	);
	return { low: first * step, high: last * step, ticks };
}

export function leakedGoroutinesValue(runtime: DiagnosticsRuntime): string {
	if (runtime.leakScannedAt || runtime.leakedGoroutines > 0)
		return formatCount(runtime.leakedGoroutines);
	return 'Not scanned';
}

export function leakedGoroutinesTitle(count: number): string {
	return `${formatCount(count)} Leaked ${count === 1 ? 'Goroutine' : 'Goroutines'}`;
}

export function hostFacts(runtime: DiagnosticsRuntime): DiagnosticRow[] {
	return [
		{
			label: 'Go',
			value: runtime.goVersion.startsWith('go')
				? runtime.goVersion.slice(2)
				: runtime.goVersion || '—'
		},
		{ label: 'Platform', value: runtime.os ? `${runtime.os}/${runtime.arch}` : '—' },
		{
			label: 'CPUs',
			value:
				runtime.gomaxprocs > 0 && runtime.gomaxprocs !== runtime.numCpu
					? `${formatCount(runtime.gomaxprocs)} of ${formatCount(runtime.numCpu)}`
					: formatCount(runtime.numCpu)
		}
	];
}

export function goroutineFacts(runtime: DiagnosticsRuntime): DiagnosticRow[] {
	return [
		{ label: 'Leaked', value: leakedGoroutinesValue(runtime) },
		{ label: 'WebSocket Workers', value: formatCount(runtime.wsWorkerGoroutines) },
		{ label: 'Cgo Calls', value: formatCount(runtime.numCgoCall) }
	];
}

export function heapRows(memory: DiagnosticsMemory): DiagnosticRow[] {
	return [
		{ label: 'Allocated', value: formatBytes(memory.heapAlloc) },
		{ label: 'Reserved', value: formatBytes(memory.heapSys) },
		{ label: 'Objects', value: formatCount(memory.heapObjects) }
	];
}

export function processRows(memory: DiagnosticsMemory): DiagnosticRow[] {
	return [
		{ label: 'System Total', value: formatBytes(memory.sys) },
		{ label: 'Stack In Use', value: formatBytes(memory.stackInuse) },
		{ label: 'Total Allocated', value: formatBytes(memory.totalAlloc) }
	];
}

export function gcRows(gc: DiagnosticsGC, memory: DiagnosticsMemory): DiagnosticRow[] {
	return [
		{ label: 'Last GC', value: formatDiagnosticTime(gc.lastGc) },
		{ label: 'Next GC At', value: formatBytes(memory.nextGc) },
		{ label: 'Total Cycles', value: formatCount(gc.numGc) },
		{ label: 'Forced Cycles', value: formatCount(memory.numForcedGc) },
		{ label: 'Total Pause', value: formatPauseNs(gc.pauseTotalNs) },
		{ label: 'CPU Time', value: `${(memory.gcCpuFraction * 100).toFixed(3)}%` }
	];
}

export function pauseRows(pauses: readonly number[]): DiagnosticRow[] {
	if (pauses.length === 0) return [];
	const total = pauses.reduce((sum, value) => sum + value, 0);
	return [
		{ label: 'Longest', value: formatPauseNs(Math.max(...pauses)) },
		{ label: 'Average', value: formatPauseNs(total / pauses.length) }
	];
}

export type PauseBar = { id: string; value: number; isLatest: boolean };

export function pauseBars(pauses: readonly number[]): PauseBar[] {
	return pauses
		.map((value, index) => ({
			id: String(pauses.length - index),
			value,
			isLatest: index === 0
		}))
		.reverse();
}

export type BarSegment = {
	id: string;
	label: string;
	value: number;
	text: string;
	tint: SystemColorName;
	opacity: number;
	systemImage?: string;
};

export function heapSegments(memory: DiagnosticsMemory): BarSegment[] {
	if (memory.heapSys <= 0) return [];
	const released = Math.max(0, memory.heapReleased);
	const idle = Math.max(0, memory.heapIdle - released);
	const inUse = Math.max(0, memory.heapInuse);
	return [
		{
			id: 'inUse',
			label: 'In Use',
			value: inUse,
			text: formatBytes(inUse),
			tint: 'indigo',
			opacity: 1
		},
		{
			id: 'idle',
			label: 'Idle',
			value: idle,
			text: formatBytes(idle),
			tint: 'indigo',
			opacity: 0.45
		},
		{
			id: 'released',
			label: 'Released',
			value: released,
			text: formatBytes(released),
			tint: 'gray',
			opacity: 0.35
		}
	];
}

type StreamKind = {
	kind: string;
	label: string;
	tint: SystemColorName;
	systemImage: string;
	count: (counts: DiagnosticsWebSocketCounts) => number;
};

const streamKinds: readonly StreamKind[] = [
	{
		kind: 'project_logs',
		label: 'Project Logs',
		tint: 'blue',
		systemImage: 'folder.fill',
		count: (counts) => counts.projectLogsActive
	},
	{
		kind: 'container_logs',
		label: 'Container Logs',
		tint: 'orange',
		systemImage: 'cube.box.fill',
		count: (counts) => counts.containerLogsActive
	},
	{
		kind: 'container_stats',
		label: 'Container Stats',
		tint: 'indigo',
		systemImage: 'chart.xyaxis.line',
		count: (counts) => counts.containerStats
	},
	{
		kind: 'container_exec',
		label: 'Terminal',
		tint: 'green',
		systemImage: 'terminal.fill',
		count: (counts) => counts.containerExec
	},
	{
		kind: 'system_stats',
		label: 'System Stats',
		tint: 'purple',
		systemImage: 'gauge.with.dots.needle.33percent',
		count: (counts) => counts.systemStats
	},
	{
		kind: 'service_logs',
		label: 'Service Logs',
		tint: 'teal',
		systemImage: 'square.stack.3d.up.fill',
		count: (counts) => counts.serviceLogsActive
	},
	{
		kind: 'diagnostics',
		label: 'Diagnostics',
		tint: 'gray',
		systemImage: 'stethoscope',
		count: (counts) => counts.diagnosticsActive
	}
];

export type ConnectionKindStyle = { label: string; tint: SystemColorName; systemImage: string };

export function connectionKindStyle(kind: string): ConnectionKindStyle {
	return (
		streamKinds.find((stream) => stream.kind === kind) ?? {
			label: kind || 'Unknown',
			tint: 'gray',
			systemImage: 'dot.radiowaves.left.and.right'
		}
	);
}

export function connectionSegments(counts: DiagnosticsWebSocketCounts): BarSegment[] {
	return streamKinds.flatMap((stream) => {
		const value = stream.count(counts);
		return value > 0
			? [
					{
						id: stream.kind,
						label: stream.label,
						value,
						text: formatCount(value),
						tint: stream.tint,
						opacity: 1,
						systemImage: stream.systemImage
					}
				]
			: [];
	});
}

export function segmentTotal(segments: readonly BarSegment[]): number {
	return segments.reduce((sum, segment) => sum + segment.value, 0);
}

export function segmentSummary(segments: readonly BarSegment[]): string {
	return segments.map((segment) => `${segment.label} ${segment.text}`).join(', ');
}

export function connectionLines(connection: WebSocketConnectionInfo): string[] {
	const origin = [connection.clientIp, connection.userId].filter((part) => !!part).join(' · ');
	return [connection.resourceId ?? '', origin].filter((line) => line !== '');
}

export function formatAge(startedAt: string, timestamp: string): string {
	const started = arcaneTimestampMs(startedAt);
	const now = arcaneTimestampMs(timestamp);
	if (started === undefined || now === undefined || started <= 0) return '—';
	const minutes = Math.floor((now - started) / 60_000);
	if (minutes < 1) return 'Now';
	if (minutes < 60) return `${minutes}m`;
	return formatUptime(minutes * 60);
}

export function actorTypeName(actorType: string): string {
	const parts = actorType.split('.');
	return parts.length > 2 ? parts.slice(-2).join('.') : actorType;
}

export function actorTypeCounts(type: ActorTypeInfo): DiagnosticRow[] {
	return [
		{
			label: 'Active',
			value:
				type.concurrencyLimit > 0
					? `${formatCount(type.activeActors)} of ${formatCount(type.concurrencyLimit)}`
					: formatCount(type.activeActors)
		},
		{ label: 'Stored States', value: formatCount(type.storedStates) },
		{ label: 'Alarms', value: formatCount(type.pendingAlarms) },
		{ label: 'Pending', value: formatCount(type.pendingJobs) },
		{ label: 'Running', value: formatCount(type.leasedAlarms) },
		{ label: 'Completed', value: formatCount(type.completedJobs) },
		{ label: 'Failed', value: formatCount(type.deadJobs) }
	];
}

export function actorTypeSummary(type: ActorTypeInfo): string {
	const parts = [
		[type.activeActors, 'active'],
		[type.leasedAlarms, 'running'],
		[type.pendingJobs, 'pending'],
		[type.completedJobs, 'completed']
	] as const;
	const visible = parts.filter(([count]) => count > 0);
	return visible.length === 0
		? 'Idle'
		: visible.map(([count, label]) => `${formatCount(count)} ${label}`).join(' · ');
}

export const maxListedActorInstances = 50;

export function actorRunsSummary(runs: Record<string, number>): string {
	const entries = Object.entries(runs).filter(([, value]) => value > 0);
	if (entries.length === 0) return 'None';
	return entries.map(([status, value]) => `${formatCount(value)} ${status}`).join(' · ');
}

export type FunctionName = { name: string; package: string };

export function splitFunctionName(label: string): FunctionName {
	const generic = label.indexOf('[');
	const slash = label.lastIndexOf('/', generic < 0 ? undefined : generic);
	const dot = label.indexOf('.', slash + 1);
	return dot <= 0 || dot === label.length - 1
		? { name: label, package: '' }
		: { name: label.slice(dot + 1), package: label.slice(0, dot) };
}

export type StackFrame = { id: string; name: string; location: string };

export function stackFrames(group: GoroutineGroup): StackFrame[] {
	return group.frames.map((frame, index) => ({
		id: String(index),
		name: splitFunctionName(frame.function).name,
		location: `${frame.file}:${frame.line}`
	}));
}

export function stackText(group: GoroutineGroup): string {
	return group.frames.map((frame) => `${frame.function}\n\t${frame.file}:${frame.line}`).join('\n');
}

export type GoroutineGroupRow = { id: string; group: GoroutineGroup };

export function goroutineRows(profile: GoroutineProfile | undefined): GoroutineGroupRow[] {
	if (!profile) return [];
	const seen = new Map<string, number>();
	return profile.groups.map((group) => {
		const base = GoroutineProfile.groupKey(group);
		const occurrence = seen.get(base) ?? 0;
		seen.set(base, occurrence + 1);
		return { id: occurrence === 0 ? base : `${base}#${occurrence}`, group };
	});
}

export function filterGoroutineRows(
	rows: readonly GoroutineGroupRow[],
	query: string
): GoroutineGroupRow[] {
	const needle = query.trim().toLowerCase();
	if (needle === '') return [...rows];
	return rows.filter(
		({ group }) =>
			group.label.toLowerCase().includes(needle) ||
			group.frames.some(
				(frame) =>
					frame.function.toLowerCase().includes(needle) || frame.file.toLowerCase().includes(needle)
			)
	);
}

export type LogLevelFilter = 'all' | 'error' | 'warn' | 'info' | 'debug';

export const logLevelFilters: { value: LogLevelFilter; title: string }[] = [
	{ value: 'all', title: 'All Levels' },
	{ value: 'error', title: 'Error' },
	{ value: 'warn', title: 'Warning' },
	{ value: 'info', title: 'Info' },
	{ value: 'debug', title: 'Debug' }
];

export type LogTone = 'error' | 'warn' | 'debug' | 'info';

export const logToneStyle: Record<LogTone, { tint: SystemColorName; systemImage: string }> = {
	error: { tint: 'red', systemImage: 'xmark.octagon.fill' },
	warn: { tint: 'orange', systemImage: 'exclamationmark.triangle.fill' },
	info: { tint: 'blue', systemImage: 'info.circle.fill' },
	debug: { tint: 'gray', systemImage: 'ladybug.fill' }
};

export function logTone(level: string): LogTone {
	const value = level.toLowerCase();
	if (value.startsWith('error')) return 'error';
	if (value.startsWith('warn')) return 'warn';
	if (value.startsWith('debug')) return 'debug';
	return 'info';
}

export type DiagnosticLogRow = { id: number; entry: ServerLogEntry; attrs: string };

export const maxDiagnosticLogRows = 1_000;

export function appendLogRows(
	rows: readonly DiagnosticLogRow[],
	incoming: readonly DiagnosticLogRow[],
	max = maxDiagnosticLogRows
): readonly DiagnosticLogRow[] {
	if (incoming.length === 0) return rows;
	const combined = [...rows, ...incoming];
	return combined.length > max ? combined.slice(combined.length - max) : combined;
}

export function filterLogRows(
	rows: readonly DiagnosticLogRow[],
	level: LogLevelFilter,
	query: string
): readonly DiagnosticLogRow[] {
	const needle = query.trim().toLowerCase();
	if (level === 'all' && needle === '') return rows;
	return rows.filter(({ entry }) => {
		if (level !== 'all' && !entry.level.toLowerCase().startsWith(level)) return false;
		return needle === '' || entry.message.toLowerCase().includes(needle);
	});
}

function formatAttrValue(value: unknown): string {
	if (value === undefined) return '';
	if (value === null) return 'null';
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint')
		return String(value);
	return JSON.stringify(value) ?? '';
}

function appendAttrParts(prefix: string, value: unknown, parts: string[]) {
	if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
		const entries = Object.entries(value as Record<string, unknown>);
		if (entries.length === 0) {
			parts.push(`${prefix}={}`);
			return;
		}
		for (const [key, child] of entries) appendAttrParts(`${prefix}.${key}`, child, parts);
		return;
	}
	parts.push(`${prefix}=${formatAttrValue(value)}`);
}

export function attrsText(attrs: Record<string, unknown> | undefined): string {
	if (!attrs) return '';
	const parts: string[] = [];
	for (const [key, value] of Object.entries(attrs)) appendAttrParts(key, value, parts);
	return parts.join('  ');
}

export function logTimeLabel(value: string): string {
	return formattedISO8601(value, 'omitted', 'standard');
}
