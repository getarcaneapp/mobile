import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { useAppIsActive } from '@/core/app-state';
import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ProjectBackup, ProjectBackupPolicy } from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { useIsScreenFocused } from '@/features/containers/hooks';
import { confirmationDialog } from '@/features/volumes/volume-support';

import {
	mergeRefreshedProjectBackups,
	projectBackupDetails,
	projectBackupIsUsable,
	projectBackupsRefreshCount,
	ProjectBackupPageSize,
	ProjectBackupPolicyDraft,
	projectPolicySummary
} from './project-backup-model';
import {
	useProjectBackupNavigation,
	useProjectBackupVersion,
	useProjectBackupVersions,
	type ProjectBackupRestoreMode
} from './project-backup-routes';
import { projectIsRunning } from './project-model';
import { projectCache } from './project-routes';

type BackupPage = { data: ProjectBackup[]; total: number };

async function fetchBackupWindow(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	start: number,
	count: number
): Promise<BackupPage> {
	const pages = await Promise.all(
		Array.from({ length: Math.max(1, Math.ceil(count / ProjectBackupPageSize)) }, (_, index) =>
			client.projectBackups.list({
				envID: environmentID,
				projectID,
				start: start + index * ProjectBackupPageSize,
				limit: ProjectBackupPageSize
			})
		)
	);
	const last = pages.at(-1);
	return {
		data: pages.flatMap((page) => page.data),
		total: last?.pagination.totalItems ?? 0
	};
}

async function loadPolicies(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string
): Promise<ProjectBackupPolicy[] | undefined> {
	try {
		const result = await client.projectBackups.policies({ envID: environmentID, projectID });
		return result.policies;
	} catch (error) {
		if (isArcaneError(error, 'notFound') || isArcaneError(error, 'forbidden')) return undefined;
		throw error;
	}
}

type LoadOutcome =
	| { kind: 'loaded'; page: BackupPage; policies?: ProjectBackupPolicy[] }
	| { kind: 'failed'; message: string }
	| { kind: 'cancelled' };

async function loadFirstPage(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string
): Promise<LoadOutcome> {
	try {
		const [page, policies] = await Promise.all([
			fetchBackupWindow(client, environmentID, projectID, 0, ProjectBackupPageSize),
			loadPolicies(client, environmentID, projectID)
		]);
		return { kind: 'loaded', page, policies };
	} catch (error) {
		if (isCancellation(error)) return { kind: 'cancelled' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function loadNextPage(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	start: number
): Promise<LoadOutcome> {
	try {
		const page = await fetchBackupWindow(
			client,
			environmentID,
			projectID,
			start,
			ProjectBackupPageSize
		);
		return { kind: 'loaded', page };
	} catch (error) {
		if (isCancellation(error)) return { kind: 'cancelled' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function refreshWindowQuietly(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	count: number
): Promise<BackupPage | undefined> {
	try {
		return await fetchBackupWindow(client, environmentID, projectID, 0, count);
	} catch {
		return undefined;
	}
}

async function deleteBackup(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	backupID: string
): Promise<boolean> {
	try {
		await client.projectBackups.delete({ envID: environmentID, projectID, backupID });
		showToast(Toasts.success('Backup deleted'));
		return true;
	} catch (error) {
		if (!isCancellation(error)) showToast(Toasts.error(friendlyErrorMessage(error)));
		return false;
	}
}

type ListState = {
	key: string;
	backups: ProjectBackup[];
	total: number;
	policies?: ProjectBackupPolicy[];
	errorMessage?: string;
	loadMoreError?: string;
	loaded: boolean;
};

export function useProjectBackups(environmentID: EnvironmentID, projectID: string) {
	const nav = useProjectBackupNavigation();
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const version = useProjectBackupVersion(environmentID, projectID);
	const isFocused = useIsScreenFocused();
	const isActive = useAppIsActive();
	const canBackup = usePermission('projects:backup', environmentID);
	const canRestore = usePermission('projects:restore', environmentID);
	const canRestoreAsNew = usePermission('projects:create', environmentID);
	const key = `${generation}:${environmentID}:${projectID}`;
	const [state, setState] = useState<ListState>({
		key,
		backups: [],
		total: 0,
		loaded: false
	});
	const [busy, setBusy] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [running] = useState(() => {
		const project = projectCache.get(environmentID, projectID);
		return project ? projectIsRunning(project) : false;
	});

	const current: ListState =
		state.key === key ? state : { key, backups: [], total: 0, loaded: false };

	const latestKey = useRef(key);
	useLayoutEffect(() => {
		latestKey.current = key;
	});

	const reload = async () => {
		if (!client) return;
		setBusy(true);
		const outcome = await withCleanup(
			() => loadFirstPage(client, environmentID, projectID),
			() => setBusy(false)
		);
		if (latestKey.current !== key) return;
		if (outcome.kind === 'loaded') {
			setState({
				key,
				backups: outcome.page.data,
				total: outcome.page.total,
				policies: outcome.policies,
				loaded: true
			});
		} else if (outcome.kind === 'failed') {
			setState((s) => ({ ...s, key, errorMessage: outcome.message, loaded: true }));
		}
	};

	const onReload = useEffectEvent(() => void reload());

	useEffect(() => {
		onReload();
	}, [key, version]);

	const pollWindow = useEffectEvent(async () => {
		const count = projectBackupsRefreshCount(current.backups);
		if (!client || count === 0 || busy) return;
		const page = await refreshWindowQuietly(client, environmentID, projectID, count);
		if (!page) return;
		setState((s) =>
			s.key !== key
				? s
				: {
						...s,
						backups: mergeRefreshedProjectBackups(s.backups, page.data, count),
						total: page.total
					}
		);
	});

	useEffect(() => {
		if (!isFocused || !isActive) return;
		const timer = setInterval(() => void pollWindow(), 5000);
		return () => clearInterval(timer);
	}, [isFocused, isActive, key]);

	const hasMore = current.backups.length < current.total;

	const loadMore = async () => {
		if (!client || loadingMore || busy || !hasMore) return;
		setLoadingMore(true);
		const outcome = await withCleanup(
			() => loadNextPage(client, environmentID, projectID, current.backups.length),
			() => setLoadingMore(false)
		);
		if (outcome.kind === 'loaded') {
			setState((s) => {
				if (s.key !== key) return s;
				const ids = new Set(s.backups.map((backup) => backup.id));
				return {
					...s,
					backups: [...s.backups, ...outcome.page.data.filter((backup) => !ids.has(backup.id))],
					total: outcome.page.total,
					loadMoreError: undefined
				};
			});
		} else if (outcome.kind === 'failed') {
			setState((s) => (s.key === key ? { ...s, loadMoreError: outcome.message } : s));
		}
	};

	const remove = async (backup: ProjectBackup) => {
		if (!client) return;
		if (await deleteBackup(client, environmentID, projectID, backup.id)) {
			useProjectBackupVersions.getState().bump(environmentID, projectID);
		}
	};

	const openRestore = (backup: ProjectBackup, mode: ProjectBackupRestoreMode) => {
		const project = projectCache.get(environmentID, projectID);
		nav.openRestore(environmentID, projectID, {
			backup,
			mode,
			projectName: project?.name ?? backup.projectName,
			running
		});
	};

	const policies = (current.policies ?? []).map(ProjectBackupPolicyDraft.fromPolicy);

	return {
		backups: current.backups,
		loaded: current.loaded,
		errorMessage: current.errorMessage,
		loadMoreError: current.loadMoreError,
		hasMore,
		busy,
		canBackup,
		canRestore,
		canRestoreAsNew,
		supportsPolicies: current.policies !== undefined,
		policySummaries: policies.map((policy) => ({
			id: policy.id,
			summary: projectPolicySummary(policy)
		})),
		refresh: reload,
		loadMore: () => void loadMore(),
		details: (backup: ProjectBackup) => projectBackupDetails(backup, formatFileBytes(backup.size)),
		isUsable: projectBackupIsUsable,
		openCreate: () => nav.openCreate(environmentID, projectID),
		openPolicies: () => nav.openPolicies(environmentID, projectID),
		restore: (backup: ProjectBackup) => openRestore(backup, 'restore'),
		restoreAsNew: (backup: ProjectBackup) => openRestore(backup, 'new'),
		requestDelete: (backup: ProjectBackup) =>
			confirmationDialog({
				title: 'Delete this backup?',
				message: 'Its snapshot is removed from storage.',
				actionTitle: 'Delete Backup',
				onConfirm: () => void remove(backup)
			})
	};
}

export type ProjectBackupsModel = ReturnType<typeof useProjectBackups>;
