import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ProjectVolume } from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import { useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import {
	projectVolumeChecked,
	restorableProjectVolumes,
	restoreAsNewCheckedByDefault,
	restoreAsNewSharesExternalVolumes,
	restoredProjectName,
	selectedProjectVolumeKeys,
	type VolumeOverrides
} from './project-backup-model';
import {
	useProjectBackupVersions,
	type ProjectBackupRestorePayload
} from './project-backup-routes';
import { routePayloads } from './project-routes';
import { useDismissScreen } from './use-dismiss-screen';

type Outcome =
	| { kind: 'done'; name?: string }
	| { kind: 'failed'; message: string }
	| { kind: 'cancelled' };

async function runRestore(work: () => Promise<string | undefined>): Promise<Outcome> {
	try {
		return { kind: 'done', name: await work() };
	} catch (error) {
		if (isCancellation(error)) return { kind: 'cancelled' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function restoreInPlace(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	backupID: string,
	request: { files: boolean; volumes: string[]; redeploy?: boolean }
): Promise<string | undefined> {
	await client.projectBackups.restore({ envID: environmentID, projectID, backupID, request });
	return undefined;
}

async function restoreAsNew(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	backupID: string,
	request: { name: string; volumes: string[]; start: boolean; shareExternalVolumes: boolean }
): Promise<string | undefined> {
	const created = await client.projectBackups.restoreAsNew({
		envID: environmentID,
		projectID,
		backupID,
		request
	});
	return created.name;
}

const allSelectable = () => true;

export function useProjectBackupRestore() {
	const dismiss = useDismissScreen();
	const {
		id = '',
		envID = '0',
		token
	} = useLocalSearchParams<{
		id?: string;
		envID?: string;
		token?: string;
	}>();
	const [payload] = useState(() => routePayloads.get<ProjectBackupRestorePayload>(token));
	useEffect(() => () => routePayloads.delete(token), [token]);
	const client = useClientManager((s) => s.client);
	const canRestoreFiles = usePermission('projects:update', envID);
	const canStart = usePermission('projects:deploy', envID);
	const backup = payload?.backup;
	const isNew = payload?.mode === 'new';
	const [files, setFiles] = useState(() => (backup?.files ?? false) && canRestoreFiles);
	const [overrides, setOverrides] = useState<VolumeOverrides>({});
	const [redeploy, setRedeploy] = useState(true);
	const [name, setName] = useState(() => restoredProjectName(payload?.projectName ?? ''));
	const [start, setStart] = useState(false);
	const [shareExternal, setShareExternal] = useState(false);
	const [busy, setBusy] = useState(false);
	const [formError, setFormError] = useFormError();

	const volumes: ProjectVolume[] = restorableProjectVolumes(backup?.volumes ?? [], isNew);
	const checkedByDefault = isNew ? restoreAsNewCheckedByDefault : undefined;
	const selected = selectedProjectVolumeKeys(volumes, overrides, allSelectable, checkedByDefault);
	const sharesExternal =
		isNew && restoreAsNewSharesExternalVolumes(backup?.volumes ?? [], selected);

	const submit = async () => {
		if (!client || !backup || busy) return;
		setBusy(true);
		setFormError(undefined);
		const outcome = await withCleanup(
			() =>
				runRestore(() =>
					isNew
						? restoreAsNew(client, envID, id, backup.id, {
								name: name.trim(),
								volumes: selected,
								start: start && canStart,
								shareExternalVolumes: shareExternal
							})
						: restoreInPlace(client, envID, id, backup.id, {
								files,
								volumes: selected,
								redeploy: payload?.running ? redeploy : undefined
							})
				),
			() => setBusy(false)
		);
		if (outcome.kind === 'done') {
			if (isNew) {
				useResourceMutationStore.getState().markChanged('projects', envID);
				showToast(Toasts.success(`Restored ${outcome.name ?? name.trim()}`));
			} else {
				showToast(Toasts.info('Restore started'));
			}
			useProjectBackupVersions.getState().bump(envID, id);
			dismiss();
		} else if (outcome.kind === 'failed') {
			setFormError(outcome.message);
		}
	};

	const canSubmit = isNew
		? name.trim() !== '' && (!sharesExternal || shareExternal)
		: files || selected.length > 0;

	return {
		available: backup !== undefined,
		isNew,
		title: isNew ? 'Restore as New Project' : 'Restore Backup',
		backupFiles: backup?.files ?? false,
		canRestoreFiles,
		files: isNew ? true : files,
		setFiles,
		volumes,
		isChecked: (volume: ProjectVolume) =>
			projectVolumeChecked(volume, overrides, allSelectable, checkedByDefault),
		setChecked: (volume: ProjectVolume, checked: boolean) =>
			setOverrides((o) => ({ ...o, [volume.key]: checked })),
		volumeNote: (volume: ProjectVolume) => {
			if (volume.kind === 'bind')
				return 'Restoring this bind mount replaces the contents of the host directory.';
			if (isNew && volume.kind === 'external')
				return 'External volume: the new project keeps its name, so it is restored only if no volume of that name exists.';
			return undefined;
		},
		sharingNote:
			'The new project shares host bind mounts and unrestored external volumes with the original project. Bind mount data is not restored.',
		showsRedeploy: !isNew && (payload?.running ?? false),
		redeploy,
		setRedeploy,
		name,
		setName,
		canStart,
		start: start && canStart,
		setStart,
		showsShareExternal: isNew,
		shareExternal,
		setShareExternal,
		busy,
		formError,
		canSubmit: !busy && canSubmit,
		submit: () => void submit(),
		cancel: dismiss
	};
}

export type ProjectBackupRestoreModel = ReturnType<typeof useProjectBackupRestore>;
