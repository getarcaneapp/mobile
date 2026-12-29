import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { useAppIsActive } from '@/core/app-state';
import { friendlyErrorMessage } from '@/core/errors';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentName } from '@/stores/environments-store';

import { useIsScreenFocused } from '@/features/containers/hooks';

import {
	hasActiveRun,
	isJobRunning,
	jobItemCache,
	runJob,
	useRunningJobs,
	type JobItem
} from './job-model';
import { runsAtClockTime } from './schedule-presets';
import { rememberServerTimeZone, useServerTimeZone } from './server-time-zone';
import { useJobSchedule } from './use-job-schedule';

const activeRunPollMs = 5000;

export function useJobDetail() {
	const {
		id = '',
		envID = '0',
		envName
	} = useLocalSearchParams<{ id?: string; envID?: string; envName?: string }>();
	const [item, setItem] = useState<JobItem | undefined>(() => jobItemCache.get(envID, id));
	const [errorMessage, setErrorMessage] = useState<string>();
	const isRunning = useRunningJobs((s) => (item ? isJobRunning(item, s.ids) : false));
	const client = useClientManager((s) => s.client);
	const [revision, setRevision] = useState(0);
	const [settledRevision, setSettledRevision] = useState<number>();
	const reload = () => setRevision((current) => current + 1);
	const schedule = useJobSchedule(envID, item?.value, reload);
	const environmentName = useEnvironmentName(envID);
	const isActiveAgent = useClientManager(
		(s) => s.activeEnvironmentID === envID && !s.allEnvironmentsPreview
	);
	const showsClockTime = item !== undefined && runsAtClockTime(item.value.schedule);
	const timeZone = useServerTimeZone(showsClockTime ? envID : undefined);
	const isAppActive = useAppIsActive();
	const isFocused = useIsScreenFocused();
	const polls = isAppActive && isFocused && item !== undefined && hasActiveRun(item.value);

	useEffect(() => {
		if (!client) return;
		const { cacheSessionIdentity } = useClientManager.getState();
		let cancelled = false;
		void client.jobs
			.list({ envID })
			.then((response) => {
				if (cancelled || cacheSessionIdentity !== useClientManager.getState().cacheSessionIdentity)
					return;
				rememberServerTimeZone(cacheSessionIdentity, envID, response.timezone);
				const job = response.jobs.find((candidate) => candidate.id === id);
				if (!job) {
					setItem(undefined);
					setErrorMessage('Job not found.');
					return;
				}
				const next: JobItem = {
					environmentID: envID,
					environmentName: envName,
					value: job,
					id: envName === undefined ? job.id : `${envID}/${job.id}`
				};
				jobItemCache.set(next);
				setItem(next);
				setErrorMessage(undefined);
			})
			.catch((error: unknown) => {
				if (!cancelled) setErrorMessage(friendlyErrorMessage(error));
			})
			.finally(() => {
				if (!cancelled) setSettledRevision(revision);
			});
		return () => {
			cancelled = true;
		};
	}, [client, envID, envName, id, revision]);

	useEffect(() => {
		if (!polls || settledRevision !== revision) return;
		const timer = setTimeout(() => setRevision((current) => current + 1), activeRunPollMs);
		return () => clearTimeout(timer);
	}, [polls, revision, settledRevision]);

	return {
		item,
		environmentID: envID,
		agentName: envName ?? (isActiveAgent ? undefined : environmentName),
		schedule,
		timeZone,
		refresh: async () => {
			reload();
			await schedule.load();
		},
		errorMessage,
		isRunning,
		run: () => {
			if (item) void runJob(item).then(reload);
		}
	};
}

export type JobDetailModel = ReturnType<typeof useJobDetail>;
