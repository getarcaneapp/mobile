import {
	backendFormField as field,
	DynamicResource,
	type BackendFormField
} from '@/features/customize/dynamic-resources/dynamic-resource';
import type { DynamicFormPayload } from '@/features/customize/dynamic-resources/dynamic-resource-routes';
import type { GitOpsService, GitOpsSync, GitRepository } from '@/sdk';
import { showToast, Toasts } from '@/ui/toast';

import {
	projectGitPaths,
	type ProjectGitBackupProps,
	type ProjectGitMode
} from './project-git-backup-model';

export function projectGitForm({
	project,
	environmentID,
	mode,
	sync,
	repositories,
	gitops,
	onSaved
}: ProjectGitBackupProps & {
	mode: ProjectGitMode;
	sync?: GitOpsSync;
	repositories: GitRepository[];
	gitops: GitOpsService;
	onSaved: () => void;
}): DynamicFormPayload {
	const title = mode === 'backup' ? 'Git Backup' : 'Git Sync';
	const fields: BackendFormField[] = [field('name', 'Name', { required: true })];
	if (repositories.length && (!sync || repositories.some((r) => r.id === sync.repositoryId))) {
		fields.push(
			field('repositoryId', 'Repository', {
				type: {
					kind: 'choice',
					options: ['', ...repositories.map((r) => r.id)],
					labels: {
						'': 'Select Repository',
						...Object.fromEntries(repositories.map((r) => [r.id, r.name]))
					}
				}
			})
		);
	} else fields.push(field('repositoryId', 'Repository ID', { required: true }));
	fields.push(field('branch', 'Branch', { required: true }));
	if (!sync) fields.push(field('backupDirectory', 'Repository Directory', { required: true }));
	fields.push(
		field('backupPaths', 'Additional Paths', {
			type: { kind: 'multiline' },
			placeholder: 'One project-relative path per line',
			clearable: true
		}),
		field('backupOnSave', 'Push on Save', { type: { kind: 'toggle' } }),
		field('autoSync', 'Auto Sync', { type: { kind: 'toggle' } }),
		field('syncInterval', 'Interval (minutes)', { type: { kind: 'number' } })
	);
	return {
		title: `${sync ? 'Edit' : 'Set Up'} ${title}`,
		fields,
		initial: DynamicResource.make(sync?.id ?? '', {
			name: sync?.name ?? `${project.name} ${title}`,
			repositoryId: sync?.repositoryId ?? '',
			branch: sync?.branch ?? 'main',
			backupDirectory: sync?.backupDirectory ?? project.name,
			backupPaths: sync?.backupPaths?.join('\n') ?? '',
			backupOnSave: sync?.backupOnSave ?? true,
			autoSync: sync?.autoSync ?? false,
			syncInterval: sync?.syncInterval || 5
		}),
		onSubmit: async (body) => {
			const { name, repositoryId, branch, backupDirectory, syncInterval } = body;
			if (
				typeof name !== 'string' ||
				typeof repositoryId !== 'string' ||
				typeof branch !== 'string'
			)
				throw new Error('Enter a name, repository and branch.');
			if (typeof syncInterval !== 'number' || !Number.isInteger(syncInterval) || syncInterval < 1)
				throw new Error('Enter an interval of at least one minute.');
			const values = {
				name,
				repositoryId,
				branch,
				syncInterval,
				backupOnSave: body.backupOnSave === true,
				autoSync: body.autoSync === true,
				backupPaths: projectGitPaths(
					typeof body.backupPaths === 'string' ? body.backupPaths : '',
					mode,
					sync?.backupPaths
				)
			};
			if (sync) await gitops.updateSync({ id: sync.id, envID: environmentID, body: values });
			else {
				if (typeof backupDirectory !== 'string') throw new Error('Enter a repository directory.');
				await gitops.createSync({
					envID: environmentID,
					body: { ...values, mode, projectId: project.id, backupDirectory }
				});
			}
			showToast(Toasts.success(`${title} saved`));
			onSaved();
		}
	};
}
