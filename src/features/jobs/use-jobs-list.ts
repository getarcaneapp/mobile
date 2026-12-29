import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { useDebounced, useOnChange } from '@/features/containers/hooks';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { JobStatus } from '@/sdk/models/jobSchedule/JobSchedule';
import { useClientManager } from '@/stores/client-manager';
import { listCacheKey, useEnvironmentPagedList } from '@/stores/environment-paged-list';
import { useEnvironmentFilter, useEnvironmentsStore } from '@/stores/environments-store';
import { showToast, Toasts } from '@/ui/toast';

import {
	copyJobName,
	copyJobSchedule,
	jobGroups,
	isJobRunning,
	runJob,
	useRunningJobs,
	type JobItem
} from './job-model';
import { useJobsNavigation } from './jobs-routes';
import { rememberServerTimeZone } from './server-time-zone';

export type JobsListProps = {
	environmentID: EnvironmentID;
	allEnvironments: boolean;
};

export function useJobsList({ environmentID, allEnvironments }: JobsListProps) {
	const [list, snapshot] = useEnvironmentPagedList<JobStatus>();
	const client = useClientManager((s) => s.client);
	const navigation = useJobsNavigation();
	const runningIDs = useRunningJobs((s) => s.ids);
	const [searchText, setSearchText] = useState('');
	const debouncedSearchText = useDebounced(searchText, 200);

	const load = useCallback(async () => {
		const { client: current, cacheSessionIdentity: session } = useClientManager.getState();
		if (!current) return;
		const environments = await useEnvironmentsStore
			.getState()
			.listEnvironments(environmentID, allEnvironments);
		await list.reload(
			environments,
			async (envID) => {
				const { jobs, timezone } = await current.jobs.list({ envID });
				rememberServerTimeZone(session, envID, timezone);
				return {
					items: jobs,
					pagination: {
						totalPages: 1,
						totalItems: jobs.length,
						currentPage: 1,
						itemsPerPage: Math.max(jobs.length, 1)
					}
				};
			},
			{
				localKey: listCacheKey('jobs', environmentID, allEnvironments).key,
				unavailableMessage: useEnvironmentsStore.getState().catalogError(allEnvironments)
			}
		);
		const { items, errorMessage } = list.getSnapshot();
		if (items.length > 0 && errorMessage !== undefined) showToast(Toasts.error(errorMessage));
	}, [list, environmentID, allEnvironments]);

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load])
	);
	useOnChange(client, () => void load());
	useOnChange(useEnvironmentFilter(), () => void load());

	const jobs = snapshot.items;
	const { groups, filteredCount } = useMemo(
		() => jobGroups(jobs, debouncedSearchText),
		[jobs, debouncedSearchText]
	);

	return {
		snapshot,
		jobs,
		groups,
		filteredJobCount: filteredCount,
		searchText,
		setSearchText,
		load,
		isRunning: (job: JobItem) => isJobRunning(job, runningIDs),
		canRun: (job: JobItem) => !isJobRunning(job, runningIDs) && job.value.enabled,
		run: (job: JobItem) => void runJob(job),
		copyName: (job: JobItem) => copyJobName(job.value),
		copySchedule: (job: JobItem) => copyJobSchedule(job.value),
		openDetail: (job: JobItem) => navigation.openDetail(job)
	};
}

export type JobsListModel = ReturnType<typeof useJobsList>;
