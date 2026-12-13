import { describe, expect, it } from 'vite-plus/test';

import { translateRouteForV3 } from '../client/v3Routes';
import { HostMetricsHistory, HostTemperatures } from '../models/metrics/Metrics';
import { NotificationEvents } from '../models/notification/Notification';

function route(method: string, path: string) {
	const translated = translateRouteForV3({ method, path, query: [] });
	const search = translated.query.map((item) => `${item.name}=${item.value ?? ''}`).join('&');
	return `${translated.method} ${translated.path}${search ? `?${search}` : ''}`;
}

describe('host metrics models', () => {
	it('decodes a host history with nullable rates and temperatures', () => {
		const history = HostMetricsHistory.decode({
			from: '2026-12-13T00:00:00Z',
			to: '2026-12-13T01:00:00Z',
			bucketSeconds: 30,
			sampleIntervalSeconds: 30,
			enabled: true,
			disks: [{ mountpoint: '/', device: 'sda1', fstype: 'ext4', usedBytes: 1, totalBytes: 2 }],
			points: [
				{
					timestamp: '2026-12-13T00:00:30Z',
					networkRxBytesPerSecond: null,
					networkTxBytesPerSecond: 12.5,
					cpuTemperature: 55.2,
					cpuPercent: 12,
					memoryPercent: 40,
					diskPercent: 50,
					loadAverage1: 0.4,
					loadAverage5: 0.3,
					loadAverage15: 0.2,
					memoryUsedBytes: 4,
					memoryTotalBytes: 8,
					diskUsedBytes: 1,
					diskTotalBytes: 2
				}
			]
		});
		expect(history.enabled).toBe(true);
		expect(history.disks?.[0]?.mountpoint).toBe('/');
		expect(history.points[0]?.networkRxBytesPerSecond).toBe(undefined);
		expect(history.points[0]?.networkTxBytesPerSecond).toBe(12.5);
		expect(history.points[0]?.cpuTemperature).toBe(55.2);
		expect(history.points[0]?.memoryTemperature).toBe(undefined);
	});

	it('decodes empty and partial temperature readings', () => {
		const empty = HostTemperatures.decode({});
		expect(HostTemperatures.isEmpty(empty)).toBe(true);
		const reading = HostTemperatures.decode({
			diskTemperature: 41,
			sensors: [{ key: 'nvme', temperature: 41 }, { key: 'bad' }]
		});
		expect(HostTemperatures.isEmpty(reading)).toBe(false);
		expect(reading.sensors).toEqual([{ key: 'nvme', temperature: 41 }]);
	});
});

describe('notification events', () => {
	it('defaults the new container and metrics events to on and round-trips them', () => {
		const decoded = NotificationEvents.decode({ image_update: true, container_oom: false });
		expect(decoded.containerOom).toBe(false);
		expect(decoded.containerDied).toBe(true);
		expect(decoded.metricsAlert).toBe(true);
		expect(NotificationEvents.encode(decoded)).toMatchObject({
			container_oom: false,
			container_died: true,
			container_unhealthy: true,
			metrics_alert: true
		});
	});
});

describe('v3 metrics and swarm force update routes', () => {
	it('maps metrics endpoints onto agent paths', () => {
		expect(route('GET', 'environments/e1/metrics/host')).toBe('GET agents/e1/metrics/host');
		expect(route('GET', 'environments/e1/system/temperatures')).toBe(
			'GET agents/e1/system/temperatures'
		);
	});

	it('sends swarm force updates as service and stack actions', () => {
		expect(route('POST', 'environments/0/swarm/services/s1/force-update')).toBe(
			'POST agents/0/swarm/services/s1?action=force-update'
		);
		expect(route('POST', 'environments/0/swarm/services/s1/rollback')).toBe(
			'POST agents/0/swarm/services/s1?action=rollback'
		);
		expect(route('POST', 'environments/0/swarm/stacks/web/force-update')).toBe(
			'POST agents/0/swarm/stacks/web/force-update'
		);
	});
});
