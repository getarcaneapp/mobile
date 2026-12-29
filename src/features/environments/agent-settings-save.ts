import { hasPermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { isScheduleKey } from '@/features/jobs/job-schedule-keys';
import { publishSchedules } from '@/features/jobs/schedule-updates';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';

type Changes = Record<string, string>;

const canUpdateJobs = (environmentID: EnvironmentID) =>
	hasPermission(Permission.Jobs.manage, environmentID);

export const canUpdateSettings = (environmentID: EnvironmentID) =>
	hasPermission(Permission.EnvironmentSettings.update, environmentID);

const settingsAcceptSchedules = () => useClientManager.getState().apiGeneration !== 'v3';

export const canUpdateSchedules = (environmentID: EnvironmentID) =>
	canUpdateJobs(environmentID) || (settingsAcceptSchedules() && canUpdateSettings(environmentID));

export const canUpdateSetting = (environmentID: EnvironmentID, key: string) =>
	isScheduleKey(key) ? canUpdateSchedules(environmentID) : canUpdateSettings(environmentID);

export function splitSettingChanges(environmentID: EnvironmentID, changes: Changes) {
	const schedules: Changes = {};
	const settings: Changes = {};
	const usesJobs = canUpdateJobs(environmentID) || !settingsAcceptSchedules();
	for (const [key, value] of Object.entries(changes)) {
		if (usesJobs && isScheduleKey(key)) schedules[key] = value;
		else settings[key] = value;
	}
	return { schedules, settings };
}

async function attempt(
	changes: Changes,
	allowed: boolean,
	permission: string,
	send: () => Promise<unknown>
): Promise<string | undefined> {
	if (Object.keys(changes).length === 0) return undefined;
	if (!allowed) return `You don't have permission to update ${permission} on this agent.`;
	try {
		await send();
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

function saveError(
	settingsError: string | undefined,
	schedulesError: string | undefined,
	savedCount: number
): string | undefined {
	if (settingsError !== undefined && schedulesError !== undefined)
		return settingsError === schedulesError ? settingsError : `${settingsError}\n${schedulesError}`;
	if (savedCount === 0) return settingsError ?? schedulesError;
	if (schedulesError !== undefined)
		return `Settings saved, but not the schedule: ${schedulesError}`;
	if (settingsError !== undefined)
		return `Schedule saved, but not the other settings: ${settingsError}`;
	return undefined;
}

export async function saveSettingChanges(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	changes: Changes
): Promise<{ saved: Changes; error: string | undefined }> {
	const { schedules, settings } = splitSettingChanges(environmentID, changes);
	const settingsError = await attempt(settings, canUpdateSettings(environmentID), 'settings', () =>
		client.settings.updateSettings({ envID: environmentID, body: settings })
	);
	const schedulesError = await attempt(schedules, canUpdateJobs(environmentID), 'jobs', () =>
		client.jobs.updateSchedules({ envID: environmentID, body: schedules })
	);
	const saved = {
		...(settingsError === undefined ? settings : {}),
		...(schedulesError === undefined ? schedules : {})
	};
	const savedSchedules = Object.fromEntries(
		Object.entries(saved).filter(([key]) => isScheduleKey(key))
	);
	if (Object.keys(savedSchedules).length > 0 && client === useClientManager.getState().client)
		publishSchedules(environmentID, savedSchedules);
	return { saved, error: saveError(settingsError, schedulesError, Object.keys(saved).length) };
}
