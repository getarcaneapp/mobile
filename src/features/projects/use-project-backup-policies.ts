import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { deepEqual } from '@/core/deep-equal';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { newBackupSchedule } from '@/features/jobs/cron-format';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { S3Destination } from '@/sdk/models/backup/S3Destination';
import type { ProjectVolume } from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { formErrorOr, useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { ProjectBackupPolicyDraft } from './project-backup-model';
import { useProjectBackupVersions } from './project-backup-routes';
import { useDismissScreen } from './use-dismiss-screen';

type Loaded = {
	key: string;
	policies: ProjectBackupPolicyDraft[];
	savedPolicies: ProjectBackupPolicyDraft[];
	volumes: ProjectVolume[];
	destinations: S3Destination[];
	errorMessage?: string;
	ready: boolean;
};

async function loadPolicyEditor(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	canListDestinations: boolean
): Promise<Omit<Loaded, 'key'>> {
	try {
		const [collection, options, destinations] = await Promise.all([
			client.projectBackups.policies({ envID: environmentID, projectID }),
			client.projectBackups.backupOptions({ envID: environmentID, projectID }),
			canListDestinations
				? client.s3Destinations.options().catch(() => [] as S3Destination[])
				: Promise.resolve([] as S3Destination[])
		]);
		const policies = collection.policies.map(ProjectBackupPolicyDraft.fromPolicy);
		return {
			policies,
			savedPolicies: policies,
			volumes: options.volumes,
			destinations,
			ready: true
		};
	} catch (error) {
		return {
			policies: [],
			savedPolicies: [],
			volumes: [],
			destinations: [],
			ready: false,
			errorMessage: isCancellation(error) ? undefined : friendlyErrorMessage(error)
		};
	}
}

async function savePolicies(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	policies: ProjectBackupPolicyDraft[]
): Promise<string | undefined> {
	try {
		await client.projectBackups.updatePolicies({
			envID: environmentID,
			projectID,
			policies: policies.map(ProjectBackupPolicyDraft.update)
		});
		return undefined;
	} catch (error) {
		return isCancellation(error) ? '' : friendlyErrorMessage(error);
	}
}

export function useProjectBackupPolicies() {
	const dismiss = useDismissScreen();
	const { id = '', envID = '0' } = useLocalSearchParams<{ id?: string; envID?: string }>();
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const canListDestinations = usePermission('s3-destinations:list', null);
	const canEdit = usePermission('projects:backup', envID);
	const key = `${generation}:${envID}:${id}`;
	const [loaded, setLoaded] = useState<Loaded>();
	const [busy, setBusy] = useState(false);
	const [saveError, setSaveError] = useFormError();

	const load = useEffectEvent(async (isCancelled: () => boolean) => {
		if (!client) return;
		const result = await loadPolicyEditor(client, envID, id, canListDestinations);
		if (isCancelled()) return;
		setLoaded({ key, ...result });
	});

	useEffect(() => {
		let cancelled = false;
		void load(() => cancelled);
		return () => {
			cancelled = true;
		};
	}, [key]);

	const current = loaded?.key === key ? loaded : undefined;
	const policies = current?.policies ?? [];
	const volumes = current?.volumes ?? [];
	const leave = useUnsavedChanges(!deepEqual(policies, current?.savedPolicies ?? []));

	const setPolicies = (
		next: (policies: ProjectBackupPolicyDraft[]) => ProjectBackupPolicyDraft[]
	) => setLoaded((l) => (l && l.key === key ? { ...l, policies: next(l.policies) } : l));

	const update = (policyID: string, patch: Partial<ProjectBackupPolicyDraft>) =>
		setPolicies((list) => list.map((p) => (p.id === policyID ? { ...p, ...patch } : p)));

	const save = async () => {
		if (!client || !current?.ready || busy) return;
		setBusy(true);
		setSaveError(undefined);
		const error = await withCleanup(
			() => savePolicies(client, envID, id, current.policies),
			() => setBusy(false)
		);
		if (error === undefined) {
			showToast(Toasts.success('Backup schedules saved'));
			useProjectBackupVersions.getState().bump(envID, id);
			leave(dismiss);
		} else if (error !== '') {
			setSaveError(error);
		}
	};

	return {
		environmentID: envID,
		isLoading: current === undefined,
		ready: current?.ready ?? false,
		canEdit,
		policies,
		volumes,
		destinations: current?.destinations ?? [],
		busy,
		formError: formErrorOr(saveError, current?.errorMessage),
		canSave:
			canEdit &&
			(current?.ready ?? false) &&
			!busy &&
			policies.every(ProjectBackupPolicyDraft.isValid),
		update,
		isVolumeChecked: (policy: ProjectBackupPolicyDraft, volume: ProjectVolume) =>
			ProjectBackupPolicyDraft.volumeChecked(policy, volume),
		setVolumeChecked: (policy: ProjectBackupPolicyDraft, volume: ProjectVolume, checked: boolean) =>
			setPolicies((list) =>
				list.map((p) =>
					p.id === policy.id
						? ProjectBackupPolicyDraft.toggleVolume(p, volumes, volume.key, checked)
						: p
				)
			),
		remove: (policyID: string) => setPolicies((list) => list.filter((p) => p.id !== policyID)),
		add: () => {
			const draft = ProjectBackupPolicyDraft.make(randomUUID(), newBackupSchedule());
			setPolicies((list) => [...list, draft]);
		},
		save: () => void save()
	};
}

export type ProjectBackupPoliciesModel = ReturnType<typeof useProjectBackupPolicies>;
