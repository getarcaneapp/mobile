import type { UpdateJobScheduleConfig } from '@/sdk/models/jobSchedule/JobSchedule';

const scheduleKeys = {
	autoHealInterval: true,
	autoUpdateInterval: true,
	dockerClientRefreshInterval: true,
	environmentHealthInterval: true,
	eventCleanupInterval: true,
	expiredSessionsCleanupInterval: true,
	imageAutoPatchInterval: true,
	pollingInterval: true,
	scheduledPruneInterval: true,
	vulnerabilityScanInterval: true
} satisfies Record<keyof UpdateJobScheduleConfig, true>;

export type ScheduleKey = keyof typeof scheduleKeys;

export const isScheduleKey = (key: string | undefined): key is ScheduleKey =>
	key !== undefined && Object.hasOwn(scheduleKeys, key);
