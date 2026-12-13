import { describe, expect, it } from 'vite-plus/test';

import { NotificationTestType } from '@/sdk/models/notification/Notification';

import {
	noNotificationEventSupport,
	notificationEventSupport,
	supportedTestTypes
} from '../notification-event-types';

describe('notification event support', () => {
	it('detects metrics alerts and container events from setting keys', () => {
		expect(notificationEventSupport(new Set(['metricsEnabled']))).toEqual({
			metricsAlerts: true,
			containerEvents: false
		});
		expect(
			notificationEventSupport(new Set(['metricsEnabled', 'metricsAlertCpuTemperature']))
		).toEqual({ metricsAlerts: true, containerEvents: true });
	});

	it('hides test types the server cannot send', () => {
		const types = supportedTestTypes(NotificationTestType.allCases, noNotificationEventSupport);
		expect(types).not.toContain('metrics-alert');
		expect(types).not.toContain('container-event');
		expect(types).toContain('auto-heal');
		expect(
			supportedTestTypes(NotificationTestType.allCases, {
				metricsAlerts: true,
				containerEvents: true
			})
		).toEqual([...NotificationTestType.allCases]);
	});
});
