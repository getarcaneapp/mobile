import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { useClientManager } from '@/stores/client-manager';

import { isJobRunning, jobItemCache, runJob, useRunningJobs, type JobItem } from './job-model';

export function useJobDetail() {
	const {
		id = '',
		envID = '0',
		envName
	} = useLocalSearchParams<{ id?: string; envID?: string; envName?: string }>();
	const [item, setItem] = useState<JobItem | undefined>(() => jobItemCache.get(envID, id));
	const [errorMessage, setErrorMessage] = useState<string>();
	const isRunning = useRunningJobs((s) => (item ? isJobRunning(item, s.ids) : false));

	useEffect(() => {
		const { client, cacheSessionIdentity } = useClientManager.getState();
		if (!client) return;
		let cancelled = false;
		void client.jobs
			.list({ envID })
			.then((response) => {
				if (cancelled || cacheSessionIdentity !== useClientManager.getState().cacheSessionIdentity)
					return;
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
			})
			.catch((error: unknown) => {
				if (!cancelled) setErrorMessage(friendlyErrorMessage(error));
			});
		return () => {
			cancelled = true;
		};
	}, [envID, envName, id]);

	return {
		item,
		errorMessage,
		isRunning,
		run: () => {
			if (item) void runJob(item);
		}
	};
}
