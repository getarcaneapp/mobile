import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { JobStatus } from '@/sdk/models/jobSchedule/JobSchedule';
import { Permission } from '@/sdk/models/role/Permission';
import type { PublicSetting, SettingLockReason } from '@/sdk/models/settings/Settings';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { settingLockCaption } from '@/ui/components/settings-form-draft';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { isScheduleKey, type ScheduleKey } from './job-schedule-keys';
import { isCronExpression } from './schedule-presets';
import { publishSchedules, subscribeToSchedules, type SavedSchedules } from './schedule-updates';

const noSettings: PublicSetting[] = [];

type SavedSchedule = { value: string | undefined; lockReason: SettingLockReason | undefined };

async function loadSchedule(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	key: ScheduleKey,
	canReadSettings: boolean
): Promise<SavedSchedule> {
	const [schedules, settings] = await Promise.all([
		client.jobs.getSchedules({ envID: environmentID }),
		canReadSettings ? client.settings.getSettings({ envID: environmentID }) : noSettings
	]);
	const setting = settings.find((candidate) => candidate.key === key);
	return {
		value: schedules[key],
		lockReason: setting?.locked ? (setting.lockReason ?? 'env') : undefined
	};
}

async function saveSchedule(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	key: ScheduleKey,
	value: string
): Promise<string | undefined> {
	try {
		await client.jobs.updateSchedules({ envID: environmentID, body: { [key]: value } });
		if (client === useClientManager.getState().client)
			publishSchedules(environmentID, { [key]: value });
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

export function useJobSchedule(
	environmentID: EnvironmentID,
	job: JobStatus | undefined,
	onSaved: () => void
) {
	const client = useClientManager((s) => s.client);
	const canUpdate = usePermission(Permission.Jobs.manage, environmentID);
	const canReadSettings = usePermission(Permission.EnvironmentSettings.read, environmentID);
	const key = isScheduleKey(job?.settingsKey) ? job.settingsKey : undefined;
	const [saved, setSaved] = useState<SavedSchedule>();
	const [draft, setDraft] = useState<string>();
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const saveCount = useRef(0);

	const load = useCallback(async () => {
		if (!client || key === undefined || !canUpdate) return;
		const savesAtStart = saveCount.current;
		try {
			const loaded = await loadSchedule(client, environmentID, key, canReadSettings);
			const isOutdated = saveCount.current !== savesAtStart;
			if (isOutdated) {
				setSaved((latest) => latest && { ...loaded, value: latest.value });
				return;
			}
			setSaved(loaded);
			setFormError(undefined);
		} catch (error) {
			setFormError(friendlyErrorMessage(error));
		}
	}, [client, environmentID, key, canUpdate, canReadSettings, setFormError]);

	useEffect(() => {
		void load();
	}, [load]);

	const applySchedules = useEffectEvent((savedEnvironmentID: string, schedules: SavedSchedules) => {
		const next = key === undefined ? undefined : schedules[key];
		if (savedEnvironmentID !== environmentID || next === undefined) return;
		saveCount.current += 1;
		if (saved) setSaved({ ...saved, value: next });
		else void load();
		setDraft((latest) => (latest?.trim() === next ? undefined : latest));
		onSaved();
	});

	useEffect(
		() =>
			subscribeToSchedules((savedEnvironmentID, schedules) =>
				applySchedules(savedEnvironmentID, schedules)
			),
		[]
	);

	const listed = job && isCronExpression(job.schedule) ? job.schedule : undefined;
	const current = saved ? saved.value : listed;
	const lockReason = saved?.lockReason;
	const canEdit = canUpdate && saved?.value !== undefined && lockReason === undefined;
	const value = draft ?? current ?? '';
	const hasChanges = canEdit && draft !== undefined && draft.trim() !== current;
	useUnsavedChanges(hasChanges);

	const save = async () => {
		if (!client || key === undefined || !hasChanges || isSaving) return;
		const next = value.trim();
		if (next === '') {
			setFormError('Schedule cannot be empty.');
			return;
		}
		setIsSaving(true);
		setFormError(undefined);
		const error = await saveSchedule(client, environmentID, key, next);
		setIsSaving(false);
		if (error !== undefined) {
			setFormError(error);
			return;
		}
		showToast(Toasts.success('Schedule saved'));
	};

	return {
		canEdit,
		lockCaption: settingLockCaption(lockReason),
		value,
		setValue: setDraft,
		hasChanges,
		isSaving,
		formError,
		load,
		save: () => void save(),
		discard: () => {
			setDraft(undefined);
			setFormError(undefined);
		}
	};
}

export type JobScheduleModel = ReturnType<typeof useJobSchedule>;
