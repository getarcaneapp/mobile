import { formattedISO8601 } from '@/core/date-formatting';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { formatCount } from '@/core/number-formatting';
import { arcaneTimestampMs } from '@/sdk/models/base/date';
import type {
	DiagnosticsMemory,
	DiagnosticsRuntime,
	DiagnosticsSnapshot,
	DiagnosticsWebSocketCounts,
	ServerLogEntry
} from '@/sdk/models/diagnostics/Diagnostics';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';
import type { SystemColorName } from '@/theme/colors';
import type { BarSegment } from '@/ui/charts/segmented-bar.types';

export const diagnosticsSections = {
	memory: { title: 'Memory', systemImage: 'memorychip', tint: 'indigo' },
	connections: {
		title: 'Connections',
		systemImage: 'dot.radiowaves.left.and.right',
		tint: 'green'
	},
	logs: { title: 'Server Logs', systemImage: 'text.alignleft', tint: 'blue' }
} as const satisfies Record<string, { title: string; systemImage: string; tint: SystemColorName }>;

export type DiagnosticsSection = keyof typeof diagnosticsSections;

export function diagnosticsSection(value: string | undefined): DiagnosticsSection {
	return value !== undefined && Object.hasOwn(diagnosticsSections, value)
		? (value as DiagnosticsSection)
		: 'memory';
}

export type DiagnosticRow = { label: string; value: string };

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

export type Measurement = { amount: string; unit: string };

export function measureBytes(value: number): Measurement {
	const text = formatBytes(value);
	const space = text.lastIndexOf(' ');
	return space < 0
		? { amount: text, unit: '' }
		: { amount: text.slice(0, space), unit: text.slice(space + 1) };
}

export type DiagnosticsSample = { at: number; heapInUse: number };

export const liveWindowMs = 60_000;
const liveOverlapMs = 5_000;

export function diagnosticsSample(snapshot: DiagnosticsSnapshot, now: number): DiagnosticsSample {
	return {
		at: arcaneTimestampMs(snapshot.timestamp) ?? now,
		heapInUse: snapshot.memory.heapInuse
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
