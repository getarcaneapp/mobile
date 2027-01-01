import { describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, name) => String(name) })
}));

import type { SystemStats } from '@/sdk/models/system/SystemStats';
import { appendFrame, emptySeries, type DashboardStates } from '@/stores/dashboard-stream-logic';

import {
	combinedSeries,
	containersGlance,
	containerTotals,
	cpuGlance,
	diskGlance,
	networkGlance,
	percentDomain,
	projectsGlance,
	type LiveAgent
} from '../dashboard-glance';

const stats = (extra: Partial<SystemStats> = {}) =>
	({
		cpuCount: 4,
		cpuUsage: 10,
		memoryUsage: 0,
		memoryTotal: 0,
		networkRxBytes: 0,
		networkTxBytes: 0,
		...extra
	}) as SystemStats;

const agent = (id: string, extra: Partial<LiveAgent> = {}): LiveAgent => ({
	id,
	name: id,
	tint: '#000000',
	stats: stats(),
	cpu: [],
	memory: [],
	received: [],
	sent: [],
	...extra
});

const states = (counts: Record<string, object | undefined>) =>
	Object.fromEntries(
		Object.entries(counts).map(([id, value]) => [
			id,
			{ id, name: id, hasLoaded: value !== undefined, snapshot: { containers: { counts: value } } }
		])
	) as unknown as DashboardStates;

describe('container totals', () => {
	it('adds up the agents that have loaded and splits out unhealthy containers', () => {
		const totals = containerTotals(
			states({
				a: {
					runningContainers: 3,
					stoppedContainers: 1,
					totalContainers: 4,
					unhealthyContainers: 1
				},
				b: { runningContainers: 2, stoppedContainers: 0, totalContainers: 2 },
				c: undefined
			}),
			['a', 'b', 'c']
		);
		expect(totals.loaded).toBe(2);
		const glance = containersGlance(totals, {});
		expect(glance.value).toEqual({ amount: '5' });
		expect(glance.caption).toBe('of 6 running');
		expect(glance.bar?.map((part) => [part.id, part.value])).toEqual([
			['running', 4],
			['unhealthy', 1],
			['stopped', 1]
		]);
	});

	it('uses the Docker counts until a snapshot arrives', () => {
		expect(containersGlance({ loaded: 0 }, { running: 2, total: 5 }).caption).toBe('of 5 running');
		expect(containersGlance({ loaded: 0 }, {}).isLoading).toBe(true);
	});

	it('leaves archived projects out of the active total', () => {
		const glance = projectsGlance({
			loaded: 1,
			totalProjects: 6,
			runningProjects: 3,
			stoppedProjects: 1,
			archivedProjects: 2
		});
		expect(glance.caption).toBe('of 4 running');
		expect(glance.bar?.map((part) => part.id)).toEqual(['running', 'stopped', 'archived']);
	});
});

describe('live series', () => {
	it('weights averages, adds sums and drops agents that stopped reporting', () => {
		const first = [0, 2_000, 4_000, 30_000].map((timestamp) => ({ timestamp, value: 10 }));
		const second = [0, 2_000, 4_000].map((timestamp) => ({ timestamp, value: 40 }));
		const series = [
			{ samples: first, weight: 2 },
			{ samples: second, weight: 1 }
		];
		expect(combinedSeries(series, 'average').map((point) => point.value)).toEqual([20, 20, 20, 10]);
		expect(combinedSeries(series, 'sum').map((point) => point.value)).toEqual([50, 50, 50, 10]);
		expect(combinedSeries([{ samples: first, weight: 1 }], 'sum')).toEqual(first);
		expect(combinedSeries([], 'sum')).toEqual([]);
	});

	it('turns network counters into rates and ignores counter resets', () => {
		let series = appendFrame(emptySeries, stats({ networkRxBytes: 1_000 }), 0);
		expect(series.received).toEqual([]);
		series = appendFrame(series, stats({ networkRxBytes: 5_000, networkTxBytes: 200 }), 2_000);
		expect(series.received).toEqual([{ timestamp: 2_000, value: 2_000 }]);
		expect(series.sent).toEqual([{ timestamp: 2_000, value: 100 }]);
		series = appendFrame(series, stats({ networkRxBytes: 10 }), 4_000);
		expect(series.received).toHaveLength(1);
		const older = { ...stats(), networkRxBytes: undefined } as unknown as SystemStats;
		expect(appendFrame(series, older, 6_000).received).toHaveLength(1);
	});

	it('keeps an idle CPU chart from zooming into noise', () => {
		const line = (value: number) => [
			{ id: 'cpu', tint: 'blue', points: [{ timestamp: 0, value }] }
		];
		expect(percentDomain(line(0.02))).toEqual([0, 1]);
		expect(percentDomain(line(3))).toBe('zero');
	});

	it('shows agent rows only when there is more than one agent', () => {
		expect(cpuGlance([agent('a')], 'blue').rows).toBeUndefined();
		const glance = cpuGlance(
			[agent('a'), agent('b', { stats: stats({ cpuCount: 12, cpuUsage: 50 }) })],
			'blue'
		);
		expect(glance.value).toEqual({ amount: '40.0%' });
		expect(glance.caption).toBe('of 16 cores');
		expect(glance.rows?.map((row) => row.text)).toEqual(['10%', '50%']);
	});

	it('highlights nearly full disks and waits for two network samples', () => {
		const glance = diskGlance(
			[
				agent('a', { stats: stats({ diskUsage: 95, diskTotal: 100 }) }),
				agent('b', { stats: stats({ diskUsage: 10, diskTotal: 100 }) })
			],
			'orange'
		);
		expect(glance.rows?.map((row) => row.tint)).toEqual(['orange', '#000000']);
		const tints = { received: 'green', sent: 'orange' };
		expect(networkGlance([agent('a')], tints).isLoading).toBe(true);
		const point = [{ timestamp: 0, value: 1_500 }];
		expect(networkGlance([agent('a', { received: point, sent: point })], tints).value).toEqual({
			amount: '3',
			unit: 'KB/s'
		});
	});
});
