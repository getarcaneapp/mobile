import { randomUUID } from 'expo-crypto';
import { useEffect, useEffectEvent, useState } from 'react';
import { create } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import { deepEqual } from '@/core/deep-equal';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { newBackupSchedule } from '@/features/jobs/cron-format';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { S3Destination } from '@/sdk/models/backup/S3Destination';
import type { GlobalProjectBackupOption } from '@/sdk/models/project/GlobalProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { formErrorOr, useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { useBackupNavigation } from './backup-routes';
import { backupEvents, useBackupSessionScope, useGlobalPermissions } from './backup-scope';
import {
	filterProjectOptions,
	projectChecked,
	projectOptionKey,
	ProjectScheduleDraft,
	projectVolumeGroups,
	supportsVolumeSelection,
	toggleProject,
	toggleVolume,
	volumeChecked,
	type ProjectScheduleTarget
} from './project-schedule-model';

type LoadStatus = 'loading' | 'ready' | 'failed';

type ProjectSchedulesState = {
	session: string;
	status: LoadStatus;
	loadError?: string;
	policies: ProjectScheduleDraft[];
	savedPolicies: ProjectScheduleDraft[];
	policiesReportVolumes: boolean;
	destinations: S3Destination[];
	optionsStatus: LoadStatus;
	optionsError?: string;
	options: GlobalProjectBackupOption[];
};

const initialState: ProjectSchedulesState = {
	session: '',
	status: 'loading',
	policies: [],
	savedPolicies: [],
	policiesReportVolumes: false,
	destinations: [],
	optionsStatus: 'loading',
	options: []
};

const useProjectSchedulesStore = create<ProjectSchedulesState>(() => initialState);

function updatePolicies(next: (policies: ProjectScheduleDraft[]) => ProjectScheduleDraft[]) {
	useProjectSchedulesStore.setState((state) => ({ policies: next(state.policies) }));
}

function updatePolicy(id: string, next: (policy: ProjectScheduleDraft) => ProjectScheduleDraft) {
	updatePolicies((policies) =>
		policies.map((policy) => (policy.id === id ? next(policy) : policy))
	);
}

function isCurrent(session: string) {
	return useProjectSchedulesStore.getState().session === session;
}

async function loadPolicies(client: ArcaneClient, session: string, canListDestinations: boolean) {
	try {
		const [collection, destinations] = await Promise.all([
			client.projectBackups.globalPolicies(),
			canListDestinations
				? client.s3Destinations.options().catch(() => [] as S3Destination[])
				: Promise.resolve([] as S3Destination[])
		]);
		if (!isCurrent(session)) return;
		const policies = collection.policies.map(ProjectScheduleDraft.fromPolicy);
		useProjectSchedulesStore.setState({
			status: 'ready',
			policies,
			savedPolicies: policies,
			policiesReportVolumes: supportsVolumeSelection(collection.policies, []),
			destinations
		});
	} catch (error) {
		if (!isCurrent(session) || isCancellation(error)) return;
		useProjectSchedulesStore.setState({
			status: 'failed',
			loadError: friendlyErrorMessage(error)
		});
	}
}

async function loadOptions(client: ArcaneClient, session: string) {
	try {
		const options = await client.projectBackups.globalOptions();
		if (!isCurrent(session)) return;
		useProjectSchedulesStore.setState({ optionsStatus: 'ready', options });
	} catch (error) {
		if (!isCurrent(session) || isCancellation(error)) return;
		useProjectSchedulesStore.setState({
			optionsStatus: 'failed',
			optionsError: friendlyErrorMessage(error)
		});
	}
}

async function startSession(client: ArcaneClient, session: string, canListDestinations: boolean) {
	useProjectSchedulesStore.setState({ ...initialState, session });
	await Promise.all([
		loadPolicies(client, session, canListDestinations),
		loadOptions(client, session)
	]);
}

async function retryOptions(client: ArcaneClient) {
	const { session } = useProjectSchedulesStore.getState();
	useProjectSchedulesStore.setState({ optionsStatus: 'loading', optionsError: undefined });
	await loadOptions(client, session);
}

async function savePolicies(
	client: ArcaneClient,
	policies: ProjectScheduleDraft[],
	supportsVolumes: boolean
): Promise<string | undefined> {
	try {
		await client.projectBackups.updateGlobalPolicies({
			policies: policies.map((policy) => ProjectScheduleDraft.update(policy, supportsVolumes))
		});
		return undefined;
	} catch (error) {
		return isCancellation(error) ? '' : friendlyErrorMessage(error);
	}
}

async function runPolicy(client: ArcaneClient, policyID: string): Promise<string | undefined> {
	try {
		await client.projectBackups.runGlobal({ policyID });
		return undefined;
	} catch (error) {
		return isCancellation(error) ? '' : friendlyErrorMessage(error);
	}
}

export function useProjectSchedules() {
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const permissions = useGlobalPermissions();
	const canListDestinations = permissions.has('s3-destinations:list');
	const canEdit = permissions.has('system-backups:update');
	const canRunBackups = permissions.has('system-backups:create');
	const nav = useBackupNavigation();
	const isValid = useBackupSessionScope();

	const [session] = useState(() => randomUUID());
	const [busy, setBusy] = useState(false);
	const [actionError, setActionError] = useFormError();

	const start = useEffectEvent(() => {
		if (!client) return;
		setActionError(undefined);
		void startSession(client, `${session}:${generation}`, canListDestinations);
	});

	useEffect(() => {
		start();
	}, [generation]);

	const state = useProjectSchedulesStore(
		useShallow((s) => ({
			session: s.session,
			status: s.status,
			loadError: s.loadError,
			policies: s.policies,
			savedPolicies: s.savedPolicies,
			destinations: s.destinations,
			supportsVolumes: s.policiesReportVolumes || supportsVolumeSelection([], s.options)
		}))
	);
	const current = state.session === `${session}:${generation}`;
	const ready = current && state.status === 'ready';
	const policies = current ? state.policies : [];
	const supportsVolumes = current && state.supportsVolumes;
	const leave = useUnsavedChanges(ready && !deepEqual(state.policies, state.savedPolicies), {
		isValid
	});

	const save = async () => {
		if (!client || !ready || busy) return;
		setBusy(true);
		setActionError(undefined);
		const error = await withCleanup(
			() => savePolicies(client, useProjectSchedulesStore.getState().policies, supportsVolumes),
			() => setBusy(false)
		);
		if (error === undefined) {
			showToast(Toasts.success('Backup schedules saved'));
			leave();
		} else if (error !== '') {
			setActionError(error);
		}
	};

	const run = async (policyID: string) => {
		if (!client || busy) return;
		setBusy(true);
		setActionError(undefined);
		const error = await withCleanup(
			() => runPolicy(client, policyID),
			() => setBusy(false)
		);
		if (error === undefined) {
			showToast(Toasts.info('Project backups started. Check history for completion.'));
			backupEvents.emit('history');
		} else if (error !== '') {
			showToast(Toasts.error(error));
		}
	};

	return {
		isLoading: !current || state.status === 'loading',
		ready,
		canEdit,
		policies,
		destinations: current ? state.destinations : [],
		busy,
		supportsVolumeSelection: supportsVolumes,
		formError: formErrorOr(actionError, current ? state.loadError : undefined),
		canSave: canEdit && ready && !busy && policies.every(ProjectScheduleDraft.isValid),
		canRun: (policy: ProjectScheduleDraft) =>
			canRunBackups && !busy && ProjectScheduleDraft.canRun(policy),
		update: (policyID: string, patch: Partial<ProjectScheduleDraft>) =>
			updatePolicy(policyID, (policy) => ({ ...policy, ...patch })),
		remove: (policyID: string) =>
			updatePolicies((list) => list.filter((policy) => policy.id !== policyID)),
		add: () => {
			const draft = ProjectScheduleDraft.make(randomUUID(), newBackupSchedule());
			updatePolicies((list) => [...list, draft]);
		},
		openTargets: (policyID: string, target: ProjectScheduleTarget) =>
			nav.openProjectScheduleTargets(policyID, target),
		run: (policyID: string) => void run(policyID),
		save: () => void save()
	};
}

export type ProjectSchedulesModel = ReturnType<typeof useProjectSchedules>;

export function useProjectScheduleTargets(policyID: string, target: ProjectScheduleTarget) {
	const client = useClientManager((s) => s.client);
	const canEdit = useGlobalPermissions().has('system-backups:update');
	const [search, setSearch] = useState('');
	useBackupSessionScope();
	const state = useProjectSchedulesStore(
		useShallow((s) => ({
			policy: s.policies.find((policy) => policy.id === policyID),
			options: s.options,
			optionsStatus: s.optionsStatus,
			optionsError: s.optionsError
		}))
	);
	const { policy, options } = state;

	const projects =
		policy && target === 'projects'
			? filterProjectOptions(options, search).map((option) => ({
					id: projectOptionKey(option),
					option,
					checked: projectChecked(policy, option)
				}))
			: [];
	const volumeGroups =
		policy && target === 'volumes' ? projectVolumeGroups(policy, options, search) : [];
	const mode = target === 'projects' ? policy?.selectionMode : policy?.volumeSelectionMode;

	return {
		title: target === 'projects' ? 'Projects' : 'Volumes',
		target,
		found: policy !== undefined,
		mode: mode ?? 'all',
		canEdit,
		isLoading: state.optionsStatus === 'loading',
		errorMessage: state.optionsStatus === 'failed' ? state.optionsError : undefined,
		retry: () => {
			if (client) void retryOptions(client);
		},
		search,
		setSearch,
		projects,
		volumeGroups,
		setProjectChecked: (option: GlobalProjectBackupOption, checked: boolean) =>
			updatePolicy(policyID, (draft) => toggleProject(draft, option, checked)),
		isVolumeChecked: (option: GlobalProjectBackupOption, key: string) =>
			policy ? volumeChecked(policy, option, key) : false,
		setVolumeChecked: (option: GlobalProjectBackupOption, key: string, checked: boolean) =>
			updatePolicy(policyID, (draft) => toggleVolume(draft, option, key, checked))
	};
}

export type ProjectScheduleTargetsModel = ReturnType<typeof useProjectScheduleTargets>;

async function probeSupport(client: ArcaneClient): Promise<boolean> {
	try {
		await client.projectBackups.globalPolicies();
		return true;
	} catch (error) {
		return !(isArcaneError(error, 'notFound') || isArcaneError(error, 'forbidden'));
	}
}

export function useProjectSchedulesSupport(enabled: boolean): boolean {
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const [support, setSupport] = useState<{ key: string; supported: boolean }>();
	const key = `${generation}:${enabled ? '1' : '0'}`;

	const probe = useEffectEvent(async () => {
		if (!client || !enabled) return;
		const supported = await probeSupport(client);
		setSupport({ key, supported });
	});

	useEffect(() => {
		void probe();
	}, [key]);

	return enabled && support?.key === key && support.supported;
}
