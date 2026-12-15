import type { NotificationTestType } from '@/sdk/models/notification/Notification';

export type NotificationEventSupport = {
	metricsAlerts: boolean;
	containerEvents: boolean;
	deployments: boolean;
};

export const noNotificationEventSupport: NotificationEventSupport = {
	metricsAlerts: false,
	containerEvents: false,
	deployments: false
};

export function notificationEventSupport(
	settingKeys: ReadonlySet<string>
): NotificationEventSupport {
	return {
		metricsAlerts: settingKeys.has('metricsEnabled'),
		containerEvents: settingKeys.has('metricsAlertCpuTemperature'),
		deployments: settingKeys.has('buildDefaultPlatforms')
	};
}

export function supportedTestTypes(
	allCases: readonly NotificationTestType[],
	support: NotificationEventSupport
): NotificationTestType[] {
	return allCases.filter((type) => {
		if (type === 'metrics-alert') return support.metricsAlerts;
		if (type === 'container-event') return support.containerEvents;
		if (type === 'deployment-successful' || type === 'deployment-failed')
			return support.deployments;
		return true;
	});
}
