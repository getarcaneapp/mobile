import { describe, expect, it } from 'vite-plus/test';

import {
	DiagnosticsSnapshot,
	GoroutineProfile,
	type ServerLogEntry
} from '@/sdk/models/diagnostics/Diagnostics';

import {
	actorRunsSummary,
	actorTypeCounts,
	actorTypeName,
	actorTypeSummary,
	appendLogRows,
	appendSample,
	attrsText,
	chartScale,
	connectionKindStyle,
	connectionLines,
	connectionSegments,
	diagnosticsSection,
	filterGoroutineRows,
	filterLogRows,
	formatAge,
	formatPauseNs,
	formatUptime,
	goroutineRows,
	heapSegments,
	hostFacts,
	leakedGoroutinesValue,
	liveWindow,
	liveWindowMs,
	logTone,
	measureBytes,
	measurePause,
	pauseBars,
	pauseRows,
	splitFunctionName,
	stackFrames,
	stackText,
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

	it('formats GC pauses in µs or ms', () => {
		expect(formatPauseNs(500_000)).toBe('500 µs');
		expect(formatPauseNs(2_500_000)).toBe('2.50 ms');
	});

	it('reports leak scans', () => {
		const snapshot = DiagnosticsSnapshot.decode({ runtime: { leakedGoroutines: 0 } });
		expect(leakedGoroutinesValue(snapshot.runtime)).toBe('Not scanned');
		const scanned = DiagnosticsSnapshot.decode({
			runtime: { leakedGoroutines: 0, leakScannedAt: '2026-11-24T00:00:00Z' }
		});
		expect(leakedGoroutinesValue(scanned.runtime)).toBe('0');
	});

	it('splits measurements into an amount and a unit', () => {
		expect(measureBytes(84_200_000)).toEqual({ amount: '84.2', unit: 'MB' });
		expect(measureBytes(0)).toEqual({ amount: '0', unit: 'B' });
		expect(measurePause(120_000)).toEqual({ amount: '120', unit: 'µs' });
		expect(measurePause(undefined)).toEqual({ amount: '—', unit: '' });
	});

	it('orders pauses oldest to newest and summarizes them', () => {
		expect(pauseBars([300, 200, 100])).toEqual([
			{ id: '1', value: 100, isLatest: false },
			{ id: '2', value: 200, isLatest: false },
			{ id: '3', value: 300, isLatest: true }
		]);
		expect(pauseRows([10_000, 3_000_000])).toEqual([
			{ label: 'Longest', value: '3.00 ms' },
			{ label: 'Average', value: '1.50 ms' }
		]);
		expect(pauseRows([])).toEqual([]);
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

	it('shortens namespaced actor types', () => {
		expect(actorTypeName('francis.builtin.cronjob.auto-patch.purge')).toBe('auto-patch.purge');
		expect(actorTypeName('workflow-evidence')).toBe('workflow-evidence');
	});

	it('summarizes actors', () => {
		const type = {
			actorType: 't',
			concurrencyLimit: 4,
			activeActors: 2,
			storedStates: 0,
			pendingAlarms: 0,
			pendingJobs: 3,
			leasedAlarms: 0,
			completedJobs: 0,
			deadJobs: 0,
			instances: [],
			recentFailures: []
		};
		expect(actorTypeCounts(type)[0]).toEqual({ label: 'Active', value: '2 of 4' });
		expect(actorTypeSummary(type)).toBe('2 active · 3 pending');
		expect(actorTypeSummary({ ...type, activeActors: 0, pendingJobs: 0 })).toBe('Idle');
		expect(actorRunsSummary({ completed: 3, failed: 0 })).toBe('3 completed');
		expect(actorRunsSummary({})).toBe('None');
	});

	it('falls back to memory for unknown sections', () => {
		expect(diagnosticsSection('logs')).toBe('logs');
		expect(diagnosticsSection('toString')).toBe('memory');
		expect(diagnosticsSection(undefined)).toBe('memory');
	});
});

describe('live history', () => {
	const sample = (at: number) => ({ at, heapInUse: at, goroutines: 1 });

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

	it('stretches the window until it is full', () => {
		const at = (...times: number[]) => times.map((time) => ({ at: time, value: 1 }));
		expect(liveWindow(at(100_000))).toEqual({ start: 94_000, length: 6_000 });
		expect(liveWindow(at(100_000, 120_000))).toEqual({ start: 100_000, length: 20_000 });
		expect(liveWindow(at(100_000, 165_000))).toEqual({ start: 105_000, length: liveWindowMs });
		expect(liveWindow([]).length).toBeGreaterThan(0);
	});

	it('fits a rounded scale around the values', () => {
		const { low, high, ticks } = chartScale([80_000_000, 86_000_000]);
		expect(low).toBeLessThanOrEqual(80_000_000);
		expect(high).toBeGreaterThanOrEqual(86_000_000);
		expect(low).toBeGreaterThan(60_000_000);
		expect(ticks[0]).toBe(low);
		expect(ticks.at(-1)).toBe(high);
	});

	it('keeps a usable scale for flat, zero and missing values', () => {
		for (const values of [[], [0], [0, 0], [500, 500]]) {
			const { low, high } = chartScale(values);
			expect(high).toBeGreaterThan(low);
			expect(low).toBeGreaterThanOrEqual(0);
		}
	});
});

describe('goroutine rows', () => {
	const profile = GoroutineProfile.decode({
		total: 4,
		groups: [
			{
				count: 2,
				label: 'http.serve',
				frames: [{ function: 'net/http.serve', file: 'server.go', line: 1 }]
			},
			{ count: 1, label: 'dup', frames: [] },
			{ count: 1, label: 'dup', frames: [] }
		]
	});

	it('keeps ids unique when stacks repeat', () => {
		expect(goroutineRows(profile).map((row) => row.id)).toEqual([
			'net/http.serve@server.go:1',
			'dup',
			'dup#1'
		]);
		expect(goroutineRows(undefined)).toEqual([]);
	});

	it('splits Go function names from their package', () => {
		expect(splitFunctionName('net/http.(*conn).serve')).toEqual({
			name: '(*conn).serve',
			package: 'net/http'
		});
		expect(splitFunctionName('example.com/app/ws.Run[example.com/app/x.T]')).toEqual({
			name: 'Run[example.com/app/x.T]',
			package: 'example.com/app/ws'
		});
		expect(splitFunctionName('main')).toEqual({ name: 'main', package: '' });
	});

	it('lists frames and copies the full stack', () => {
		const group = {
			count: 1,
			label: 'net/http.(*conn).serve',
			frames: [
				{ function: 'example.com/app/auth.Check', file: 'auth/check.go', line: 7 },
				{ function: 'net/http.(*conn).serve', file: 'net/http/server.go', line: 1 }
			]
		};
		expect(stackFrames(group)).toEqual([
			{ id: '0', name: 'Check', location: 'auth/check.go:7' },
			{ id: '1', name: '(*conn).serve', location: 'net/http/server.go:1' }
		]);
		expect(stackText(group)).toBe(
			'example.com/app/auth.Check\n\tauth/check.go:7\nnet/http.(*conn).serve\n\tnet/http/server.go:1'
		);
	});

	it('filters by label, function or file', () => {
		const rows = goroutineRows(profile);
		expect(filterGoroutineRows(rows, 'SERVER.GO')).toHaveLength(1);
		expect(filterGoroutineRows(rows, '  ')).toHaveLength(3);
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
