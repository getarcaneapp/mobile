import type { NotificationTestType } from '@/sdk/models/notification/Notification';

export type NotificationEventSupport = { metricsAlerts: boolean; containerEvents: boolean };

export const noNotificationEventSupport: NotificationEventSupport = {
	metricsAlerts: false,
	containerEvents: false
};

export function notificationEventSupport(
	settingKeys: ReadonlySet<string>
): NotificationEventSupport {
	return {
		metricsAlerts: settingKeys.has('metricsEnabled'),
		containerEvents: settingKeys.has('metricsAlertCpuTemperature')
	};
}

export function supportedTestTypes(
	allCases: readonly NotificationTestType[],
	support: NotificationEventSupport
): NotificationTestType[] {
	return allCases.filter((type) => {
		if (type === 'metrics-alert') return support.metricsAlerts;
		if (type === 'container-event') return support.containerEvents;
		return true;
	});
}
