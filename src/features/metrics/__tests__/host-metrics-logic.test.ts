import { describe, expect, it } from 'vite-plus/test';

import { StatsText } from '@/features/containers/container-stats-frame';
import { ArcaneError } from '@/sdk/errors/ArcaneError';
import type { HostMetricPoint } from '@/sdk/models/metrics/Metrics';

import {
	diskRows,
	formatTemperature,
	hasHistory,
	hostMetricCharts,
	projectMetricCharts,
	isUnsupportedMetricsError,
	primaryTemperature,
	seriesSummary,
	temperatureLevel,
	temperatureRows
} from '../host-metrics-logic';

const point = (overrides: Partial<HostMetricPoint> = {}): HostMetricPoint => ({
	timestamp: '2026-12-13T00:00:00Z',
	cpuPercent: 10,
	memoryPercent: 40,
	diskPercent: 70,
	loadAverage1: 0.5,
	loadAverage5: 0.4,
	loadAverage15: 0.3,
	memoryUsedBytes: 4,
	memoryTotalBytes: 10,
	diskUsedBytes: 7,
	diskTotalBytes: 10,
	...overrides
});

describe('host metrics logic', () => {
	it('summarizes series', () => {
		expect(seriesSummary([])).toBe(undefined);
		expect(seriesSummary([NaN, Infinity])).toBeUndefined();
		expect(seriesSummary([-2, NaN, -4, Infinity])).toEqual({ latest: -4, average: -3, peak: -2 });
		expect(seriesSummary([10, 30, 20])).toEqual({ latest: 20, average: 20, peak: 30 });
	});

	it('only reads CPU and memory samples for the environment summary', () => {
		const sample = {
			...point(),
			get diskPercent(): number {
				throw new Error('Unexpected disk chart');
			}
		};
		const charts = hostMetricCharts([sample], 'summary');
		expect(charts.map((chart) => [chart.id, chart.latest])).toEqual([
			['cpu', '10.0%'],
			['memory', '40.0%']
		]);
	});

	it('builds host charts and adds temperature only when reported', () => {
		const plain = hostMetricCharts([point(), point({ cpuPercent: 30 })]);
		expect(plain.map((chart) => chart.id)).toEqual(['cpu', 'memory', 'disk', 'network', 'load']);
		expect(plain[0]?.latest).toBe('30.0%');
		expect(plain[0]?.summary).toBe('Avg 20.0% · Peak 30.0%');

		const withTemps = hostMetricCharts([
			point({ cpuTemperature: 50 }),
			point(),
			point({ cpuTemperature: 70, diskTemperature: 40 })
		]);
		const temperature = withTemps.find((chart) => chart.id === 'temperature');
		expect(temperature?.series.map((s) => s.name)).toEqual(['CPU', 'Disk']);
		expect(temperature?.series[0]?.values).toEqual([50, 50, 70]);
		expect(temperature?.latest).toBe('70°C');
		expect(temperature?.summary).toBe('Peak 70°C');
	});

	it('uses project CPU and memory samples and only shows reported I/O', () => {
		const sample = {
			timestamp: '2026-12-13T00:00:00Z',
			cpuPercent: 150,
			memoryUsedBytes: 1024,
			memoryLimitBytes: 0,
			containers: 2
		};
		const charts = projectMetricCharts([sample]);
		expect(charts.map((c) => c.id)).toEqual(['cpu', 'memory']);
		expect(charts[0]?.latest).toBe('150.0%');
		expect(charts[1]?.unit).toBe('bytes');
		const rates = projectMetricCharts([
			sample,
			{ ...sample, networkRxBytesPerSecond: 0, blockWriteBytesPerSecond: 20 }
		]);
		expect(rates[2]?.id).toBe('network');
		expect(rates[3]?.series[1]?.values).toEqual([0, 20]);
	});

	it('fills missing network rates with zero', () => {
		const network = hostMetricCharts([point({ networkRxBytesPerSecond: 2000 }), point()]).find(
			(chart) => chart.id === 'network'
		);
		expect(network?.series[0]?.values).toEqual([2000, 0]);
		expect(network?.latest).toBe(`↓ ${StatsText.rate(0)}  ↑ ${StatsText.rate(0)}`);
		expect(network?.summary).toBe(`In Avg ${StatsText.rate(1000)} · Peak ${StatsText.rate(2000)}`);
	});

	it('formats temperatures and their levels', () => {
		expect(formatTemperature(undefined)).toBe('—');
		expect(formatTemperature(61.6)).toBe('62°C');
		expect(temperatureLevel(64)).toBe('normal');
		expect(temperatureLevel(65)).toBe('warning');
		expect(temperatureLevel(80)).toBe('critical');
		expect(primaryTemperature({ diskTemperature: 40, memoryTemperature: 30 })).toEqual({
			title: 'Disk',
			value: 40
		});
		expect(primaryTemperature({})).toBe(undefined);
	});

	it('lists temperature rows with sensors sorted', () => {
		const rows = temperatureRows({
			cpuTemperature: 82,
			sensors: [
				{ key: 'nvme', temperature: 45 },
				{ key: 'acpi', temperature: 30 }
			]
		});
		expect(rows.map((row) => [row.label, row.value, row.level])).toEqual([
			['CPU', '82°C', 'critical'],
			['acpi', '30°C', 'normal'],
			['nvme', '45°C', 'normal']
		]);
	});

	it('reads disk usage', () => {
		const [disk] = diskRows([
			{ mountpoint: '/', device: 'sda1', fstype: 'ext4', usedBytes: 50, totalBytes: 200 }
		]);
		expect(disk?.title).toBe('/');
		expect(disk?.percent).toBe(25);
	});

	it('treats a missing or forbidden endpoint as unsupported', () => {
		expect(isUnsupportedMetricsError(ArcaneError.notFound())).toBe(true);
		expect(isUnsupportedMetricsError(ArcaneError.forbidden())).toBe(true);
		expect(isUnsupportedMetricsError(new Error('boom'))).toBe(false);
	});

	it('knows when a history has anything to show', () => {
		expect(hasHistory(undefined)).toBe(false);
		expect(hasHistory({ enabled: false, pointCount: 0 })).toBe(false);
		expect(hasHistory({ enabled: true, pointCount: 0 })).toBe(true);
		expect(hasHistory({ enabled: false, pointCount: 1 })).toBe(true);
	});
});
