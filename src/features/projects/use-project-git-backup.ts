import { useEffect, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { formatDate } from '@/core/date-formatting';
import { friendlyErrorMessage } from '@/core/errors';
import { DynamicResource } from '@/features/customize/dynamic-resources/dynamic-resource';
import { useDynamicResourceNavigation } from '@/features/customize/dynamic-resources/dynamic-resource-routes';
import { GitOpsSyncDetails } from '@/features/customize/gitops/gitops-sync-details';
import type {
	GitBackupConflictStrategy,
	GitBackupHistoryEntry,
	GitBackupPreview,
	GitOpsService,
	GitOpsSync
} from '@/sdk';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore, useResourceVersion } from '@/stores/resource-mutation-store';
import { presentDeleteConfirmation } from '@/ui/components/delete-confirmation';
import type { StableListSection } from '@/ui/components/stable-sectioned-list.types';
import { showToast, Toasts } from '@/ui/toast';

import { projectGitForm } from './project-git-backup-form';
import {
	projectGitAccess,
	projectGitBackupTitle,
	projectGitSync,
	type ProjectGitBackupProps,
	type ProjectGitMode
} from './project-git-backup-model';

type Row = {
	id: string;
	title: string;
	value?: string;
	action?: () => void;
	destructive?: boolean;
};
type Data = {
	sync?: GitOpsSync;
	history?: GitBackupHistoryEntry[];
	historyError?: string;
	preview?: GitBackupPreview;
	previewError?: string;
	error?: string;
};

async function load(
	gitops: GitOpsService,
	envID: string,
	project: Pick<ProjectGitBackupProps['project'], 'id' | 'gitOpsManagedBy' | 'gitOpsSyncMode'>,
	v3: boolean,
	check: (permission: string) => boolean
): Promise<Data> {
	const result = await gitops.listSyncsPaginated({
		envID,
		projectId: project.id,
		mode: v3 ? 'backup,bidirectional' : 'backup',
		limit: 1
	});
	const sync = projectGitSync(project, result.data);
	if (!sync)
		return project.gitOpsManagedBy || result.data.length
			? { error: 'No matching Git connection is visible.' }
			: {};
	const access = projectGitAccess(
		check,
		v3,
		sync.mode === 'bidirectional' ? 'bidirectional' : 'backup'
	);
	const args = { envID, id: sync.id };
	const [history, preview] = await Promise.allSettled([
		access.read ? gitops.backupHistory({ ...args, limit: 20 }) : undefined,
		access.resolve && sync.backupState === 'needs_attention'
			? gitops.previewBackup(args)
			: undefined
	]);
	return {
		sync,
		history:
			history.status === 'fulfilled' && history.value ? (history.value.entries ?? []) : undefined,
		historyError: history.status === 'rejected' ? friendlyErrorMessage(history.reason) : undefined,
		preview: preview.status === 'fulfilled' ? preview.value : undefined,
		previewError: preview.status === 'rejected' ? friendlyErrorMessage(preview.reason) : undefined
	};
}

function date(value?: Date) {
	return value && Number.isFinite(value.getTime())
		? formatDate(value, 'abbreviated', 'shortened')
		: 'Never';
}

export function useProjectGitBackup({ project, environmentID }: ProjectGitBackupProps) {
	const nav = useDynamicResourceNavigation();
	const gitops = useClientManager((s) => s.client?.gitops);
	const v3 = useClientManager((s) => s.apiGeneration === 'v3');
	const permitted = usePermissionCheck();
	const check = (permission: string) => permitted(permission, environmentID);
	const { id, gitOpsManagedBy, gitOpsSyncMode } = project;
	const title = projectGitBackupTitle(project);
	const canList = check('gitops:list');
	const version = useResourceVersion('projects', environmentID);
	const [revision, setRevision] = useState(0);
	const generation = useClientManager((s) => s.clientGeneration);
	const key = JSON.stringify([
		generation,
		environmentID,
		id,
		gitOpsManagedBy,
		gitOpsSyncMode,
		v3,
		version,
		revision
	]);
	const [loaded, setLoaded] = useState<{ key: string; permitted: typeof permitted; data: Data }>();
	const data = loaded?.key === key && loaded.permitted === permitted ? loaded.data : undefined;
	const [busy, setBusy] = useState(false);
	const refresh = () => setRevision((n) => n + 1);
	const changed = () => useResourceMutationStore.getState().markChanged('projects', environmentID);
	useEffect(() => {
		if (!gitops || !canList || !title) return;
		let active = true;
		void load(gitops, environmentID, { id, gitOpsManagedBy, gitOpsSyncMode }, v3, (permission) =>
			permitted(permission, environmentID)
		).then(
			(result) => {
				if (active) setLoaded({ key, permitted, data: result });
			},
			(error) => {
				if (active) setLoaded({ key, permitted, data: { error: friendlyErrorMessage(error) } });
			}
		);
		return () => {
			active = false;
		};
	}, [
		gitops,
		id,
		gitOpsManagedBy,
		gitOpsSyncMode,
		environmentID,
		v3,
		permitted,
		canList,
		title,
		key
	]);

	const sections: StableListSection<string, Row>[] = [];
	const summary: Row[] = [];
	const actions: Row[] = [];
	const sync = data?.sync;
	const twoWay = sync?.mode === 'bidirectional';
	const mode = twoWay ? 'bidirectional' : 'backup';
	const access = projectGitAccess(check, v3, mode);
	const configure = async (mode: ProjectGitMode) => {
		if (!gitops || busy) return;
		setBusy(true);
		const open = async () => {
			const page = check('git-repositories:list')
				? await gitops.listRepositoriesPaginated({ limit: 100 })
				: undefined;
			const repositories =
				page && page.pagination.totalItems <= page.data.length
					? page.data.filter((r) => r.enabled)
					: [];
			nav.openForm(
				projectGitForm({
					project,
					environmentID,
					gitops,
					mode,
					sync,
					repositories,
					onSaved: changed
				})
			);
		};
		await open().catch((error) => showToast(Toasts.error(friendlyErrorMessage(error))));
		setBusy(false);
	};
	const perform = async (action: 'run' | 'disconnect' | GitBackupConflictStrategy) => {
		if (!gitops || !sync || busy) return;
		setBusy(true);
		const args = { envID: environmentID, id: sync.id };
		const run = async () => {
			if (action === 'disconnect') {
				await gitops.deleteSync(args);
				showToast(Toasts.success('Git disconnected'));
				return;
			}
			const result =
				action === 'run'
					? await gitops.performSync(args)
					: await gitops.resolveBackupConflict({ ...args, body: { strategy: action } });
			if (!result.success)
				showToast(Toasts.error(result.error || result.message || 'Git operation failed'));
			else
				showToast(
					Toasts.success(result.message || (twoWay ? 'Sync completed' : 'Backup completed'))
				);
		};
		await run().catch((error) => showToast(Toasts.error(friendlyErrorMessage(error))));
		changed();
		setBusy(false);
	};
	const confirm = (
		action: 'disconnect' | GitBackupConflictStrategy,
		label: string,
		message: string
	) => ({
		id: action,
		title: label,
		destructive: true,
		action: () =>
			presentDeleteConfirmation({
				title: `${label}?`,
				message,
				actions: [{ title: label, role: 'destructive', action: () => void perform(action) }]
			})
	});
	const info = (title: string, value?: string) => summary.push({ id: title, title, value });
	if (!title) return { sections, busy };
	if (!canList) info('You don’t have permission to list GitOps syncs.');
	else if (!gitops) info('Not connected');
	else if (!data) info('Loading…');
	else if (data.error) info(data.error);
	else if (!sync) {
		info('Not connected to Git');
		if (!project.isArchived) {
			if (access.create)
				actions.push({
					id: 'backup',
					title: 'Back Up to Git',
					action: () => void configure('backup')
				});
			if (projectGitAccess(check, v3, 'bidirectional').create)
				actions.push({
					id: 'sync',
					title: 'Set Up Two-Way Sync',
					action: () => void configure('bidirectional')
				});
		}
	} else {
		const details = GitOpsSyncDetails.fromResource(DynamicResource.decode(sync));
		const files = details.syncedFiles.length;
		info('Status', GitOpsSyncDetails.backupStatePresentation(details.backupState).label);
		info('Repository', sync.repository?.name ?? sync.repositoryId);
		info('Branch', sync.branch);
		if (sync.backupDirectory) info('Directory', sync.backupDirectory);
		info('Files', sync.maxSyncFiles > 0 ? `${files} of ${sync.maxSyncFiles}` : String(files));
		info(twoWay ? 'Last Sync' : 'Last Backup', date(details.lastBackupAt));
		info('Last Check', date(details.lastSyncAt));
		info('Trigger', sync.backupOnSave ? 'On Save' : 'Manual');
		if (v3 && twoWay && details.drift)
			info('Drift', GitOpsSyncDetails.driftPresentation(details.drift.status).label);
		if (sync.autoSync) info('Schedule', GitOpsSyncDetails.intervalDescription(sync.syncInterval));
		const error = GitOpsSyncDetails.visibleError(details);
		if (error) info(error);
		if (!project.isArchived && access.run && sync.backupState !== 'backing_up')
			actions.push({
				id: 'run',
				title: twoWay ? 'Sync Now' : 'Back Up Now',
				action: () => void perform('run')
			});
		if (!project.isArchived && access.edit)
			actions.push({ id: 'edit', title: 'Settings', action: () => void configure(mode) });
		if (!project.isArchived && access.disconnect)
			actions.push(
				confirm(
					'disconnect',
					'Disconnect Git',
					`Stop ${twoWay ? 'syncing' : 'backing up'} ${project.name}. Local files and repository history are kept.`
				)
			);
		if (data.previewError) info(data.previewError);
		if (data.preview && access.resolve && !project.isArchived) {
			for (const [title, changes] of [
				['Conflicts', data.preview.conflicts],
				['Changes', data.preview.changes]
			] as const) {
				sections.push({
					id: title,
					title,
					items: (changes ?? []).map((change) => ({
						id: change.path,
						title: change.path,
						value: change.change
					}))
				});
			}
			const resolve = [
				confirm(
					'use_arcane',
					'Use Arcane Files',
					twoWay
						? 'Keep Arcane’s version of conflicting files and sync all other changes both ways.'
						: 'Replace backup files in Git with Arcane’s files in a new commit.'
				)
			];
			if (twoWay)
				resolve.push(
					confirm(
						'use_repository',
						'Use Repository Files',
						'Replace conflicting local files with the repository versions and sync all other changes both ways.'
					)
				);
			sections.push({
				id: 'resolve',
				title:
					data.preview.state === 'destination_occupied'
						? 'Directory Already in Use'
						: 'Resolve Conflicts',
				items: resolve
			});
		}
		if (access.read && (data.history || data.historyError)) {
			const items = data.history?.map((entry) => ({
				id: entry.commit,
				title: entry.message.split('\n')[0] || entry.commit.slice(0, 7),
				value: `${entry.commit.slice(0, 7)} · ${entry.files?.length ?? 0} files · ${date(new Date(entry.date))}`
			}));
			sections.push({
				id: 'history',
				title: twoWay ? 'Recent Syncs' : 'Recent Backups',
				items: items?.length
					? items
					: [{ id: 'empty', title: data.historyError ?? 'No history yet' }]
			});
		}
	}
	if (data && canList) actions.push({ id: 'refresh', title: 'Refresh', action: refresh });
	sections.unshift(
		{ id: 'summary', title: twoWay ? 'Git Sync' : title, items: summary },
		{ id: 'actions', items: actions }
	);
	return { sections, busy };
}
