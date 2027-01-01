import { describe, expect, it } from 'vite-plus/test';

import { measureBytes } from '@/core/byte-formatting';
import { DiagnosticsSnapshot, type ServerLogEntry } from '@/sdk/models/diagnostics/Diagnostics';

import {
	appendLogRows,
	appendSample,
	attrsText,
	connectionKindStyle,
	connectionLines,
	connectionSegments,
	diagnosticsSection,
	filterLogRows,
	formatAge,
	formatUptime,
	heapSegments,
	hostFacts,
	liveWindowMs,
	logTone,
	type DiagnosticLogRow
} from '../diagnostics-model';

const log = (id: number, level: string, message: string): DiagnosticLogRow => ({
	id,
	entry: { time: '', level, message } as ServerLogEntry,
	attrs: ''
});

describe('diagnostics formatting', () => {
	it('formats uptime like the web UI', () => {
		expect(formatUptime(42)).toBe('42s');
		expect(formatUptime(125)).toBe('2m 5s');
		expect(formatUptime(3_700)).toBe('1h 1m');
		expect(formatUptime(90_000)).toBe('1d 1h');
	});

	it('splits measurements into an amount and a unit', () => {
		expect(measureBytes(84_200_000)).toEqual({ amount: '84.2', unit: 'MB' });
		expect(measureBytes(0)).toEqual({ amount: '0', unit: 'B' });
	});

	it('describes the host', () => {
		const { runtime } = DiagnosticsSnapshot.decode({
			runtime: { goVersion: 'go1.26.1', os: 'linux', arch: 'arm64', gomaxprocs: 4, numCpu: 8 }
		});
		expect(hostFacts(runtime).map((fact) => fact.value)).toEqual([
			'1.26.1',
			'linux/arm64',
			'4 of 8'
		]);
		expect(hostFacts({ ...runtime, gomaxprocs: 8 }).at(-1)?.value).toBe('8');
	});

	it('splits the heap into parts that add up to the reserved heap', () => {
		const { memory } = DiagnosticsSnapshot.decode({
			memory: { heapSys: 100, heapInuse: 60, heapIdle: 40, heapReleased: 10 }
		});
		expect(heapSegments(memory).map((segment) => [segment.id, segment.value])).toEqual([
			['inUse', 60],
			['idle', 30],
			['released', 10]
		]);
		expect(heapSegments({ ...memory, heapSys: 0 })).toEqual([]);
	});

	it('styles connection kinds and hides idle ones', () => {
		expect(connectionKindStyle('container_exec').label).toBe('Terminal');
		expect(connectionKindStyle('custom').label).toBe('custom');
		const { websocket } = DiagnosticsSnapshot.decode({
			websocket: { snapshot: { containerStats: 2, diagnosticsActive: 1 } }
		});
		expect(connectionSegments(websocket.snapshot).map(({ id, value }) => [id, value])).toEqual([
			['container_stats', 2],
			['diagnostics', 1]
		]);
	});

	it('formats connection ages against the server clock', () => {
		const now = '2026-12-28T12:00:00Z';
		expect(formatAge('2026-12-28T11:59:30Z', now)).toBe('Now');
		expect(formatAge('2026-12-28T11:55:00Z', now)).toBe('5m');
		expect(formatAge('2026-12-28T09:30:00Z', now)).toBe('2h 30m');
		expect(formatAge('0001-01-01T00:00:00Z', now)).toBe('—');
	});

	it('keeps the client on its own line', () => {
		const connection = { id: 'a', kind: 'diagnostics', startedAt: '' };
		expect(connectionLines(connection)).toEqual([]);
		expect(
			connectionLines({ ...connection, resourceId: '/api', clientIp: '10.0.0.1', userId: 'u' })
		).toEqual(['/api', '10.0.0.1 · u']);
	});

	it('falls back to memory for unknown sections', () => {
		expect(diagnosticsSection('logs')).toBe('logs');
		expect(diagnosticsSection('toString')).toBe('memory');
		expect(diagnosticsSection(undefined)).toBe('memory');
	});

	it.each(['gc', 'goroutines', 'actors'])('opens memory for old %s links', (section) => {
		expect(diagnosticsSection(section)).toBe('memory');
	});
});

describe('live history', () => {
	const sample = (at: number) => ({ at, heapInUse: at });

	it('drops samples that left the window', () => {
		const old = [sample(1_000), sample(50_000)];
		const next = appendSample(old, sample(50_000 + liveWindowMs));
		expect(next.map((entry) => entry.at)).toEqual([50_000, 50_000 + liveWindowMs]);
	});

	it('ignores repeats and restarts when the clock goes back', () => {
		const history = [sample(10_000)];
		expect(appendSample(history, sample(10_000))).toBe(history);
		expect(appendSample(history, sample(5_000))).toEqual([sample(5_000)]);
	});
});

describe('log rows', () => {
	it('caps the buffer to the newest rows', () => {
		const rows = appendLogRows(
			[log(1, 'INFO', 'a'), log(2, 'INFO', 'b')],
			[log(3, 'INFO', 'c')],
			2
		);
		expect(rows.map((row) => row.id)).toEqual([2, 3]);
		const unchanged = [log(1, 'INFO', 'a')];
		expect(appendLogRows(unchanged, [])).toBe(unchanged);
	});

	it('filters by level prefix and message text', () => {
		const rows = [log(1, 'ERROR', 'disk full'), log(2, 'WARN', 'slow'), log(3, 'INFO', 'Disk ok')];
		expect(filterLogRows(rows, 'error', '').map((row) => row.id)).toEqual([1]);
		expect(filterLogRows(rows, 'all', 'disk').map((row) => row.id)).toEqual([1, 3]);
		expect(filterLogRows(rows, 'all', '')).toBe(rows);
	});

	it('maps levels to tones', () => {
		expect(logTone('WARNING')).toBe('warn');
		expect(logTone('debug')).toBe('debug');
		expect(logTone('INFO')).toBe('info');
	});

	it('flattens nested attrs', () => {
		expect(attrsText({ env: 'prod', http: { status: 500, empty: {} }, ok: true, nil: null })).toBe(
			'env=prod  http.status=500  http.empty={}  ok=true  nil=null'
		);
		expect(attrsText(undefined)).toBe('');
	});
});
