import { useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { S3Destination } from '@/sdk/models/backup/S3Destination';
import type {
	CreateProjectBackupRequest,
	ProjectExportOptions,
	ProjectVolume
} from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { formErrorOr, useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import {
	projectBackupStorageOptions,
	projectVolumeChecked,
	projectVolumeSelectable,
	selectedProjectVolumeKeys,
	type VolumeOverrides
} from './project-backup-model';
import { useProjectBackupVersions } from './project-backup-routes';
import { useDismissScreen } from './use-dismiss-screen';

type Loaded = {
	key: string;
	options?: ProjectExportOptions;
	destinations: S3Destination[];
	errorMessage?: string;
};

async function loadCreateOptions(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	canListDestinations: boolean
): Promise<Omit<Loaded, 'key'>> {
	try {
		const [options, destinations] = await Promise.all([
			client.projectBackups.backupOptions({ envID: environmentID, projectID }),
			canListDestinations
				? client.s3Destinations.options().catch(() => [] as S3Destination[])
				: Promise.resolve([] as S3Destination[])
		]);
		return { options, destinations };
	} catch (error) {
		return {
			destinations: [],
			errorMessage: isCancellation(error) ? undefined : friendlyErrorMessage(error)
		};
	}
}

async function createBackup(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	request: CreateProjectBackupRequest
): Promise<string | undefined> {
	try {
		await client.projectBackups.create({ envID: environmentID, projectID, request });
		return undefined;
	} catch (error) {
		return isCancellation(error) ? '' : friendlyErrorMessage(error);
	}
}

export function useProjectBackupCreate() {
	const dismiss = useDismissScreen();
	const { id = '', envID = '0' } = useLocalSearchParams<{ id?: string; envID?: string }>();
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const canListDestinations = usePermission('s3-destinations:list', null);
	const key = `${generation}:${envID}:${id}`;
	const [loaded, setLoaded] = useState<Loaded>();
	const [overrides, setOverrides] = useState<VolumeOverrides>({});
	const [stopContainers, setStopContainers] = useState(true);
	const [destination, setDestination] =
		useState<NonNullable<CreateProjectBackupRequest['destination']>>('local');
	const [s3ID, setS3ID] = useState('');
	const [busy, setBusy] = useState(false);
	const [submitError, setSubmitError] = useFormError();

	const load = useEffectEvent(async (isCancelled: () => boolean) => {
		if (!client) return;
		const result = await loadCreateOptions(client, envID, id, canListDestinations);
		if (isCancelled()) return;
		setLoaded({ key, ...result });
		if (result.destinations.length === 1) setS3ID(result.destinations[0]?.id ?? '');
	});

	useEffect(() => {
		let cancelled = false;
		void load(() => cancelled);
		return () => {
			cancelled = true;
		};
	}, [key]);

	const current = loaded?.key === key ? loaded : undefined;
	const volumes: ProjectVolume[] = current?.options?.volumes ?? [];
	const destinations = current?.destinations ?? [];
	const needsS3 = destination !== 'local';

	const submit = async () => {
		if (!client || !current?.options || busy) return;
		setBusy(true);
		setSubmitError(undefined);
		const error = await withCleanup(
			() =>
				createBackup(client, envID, id, {
					volumes: selectedProjectVolumeKeys(volumes, overrides),
					stopContainers,
					destination,
					s3DestinationId: needsS3 ? s3ID : undefined
				}),
			() => setBusy(false)
		);
		if (error === undefined) {
			showToast(Toasts.info('Backup started'));
			useProjectBackupVersions.getState().bump(envID, id);
			dismiss();
		} else if (error !== '') {
			setSubmitError(error);
		}
	};

	return {
		isLoading: current === undefined,
		formError: formErrorOr(submitError, current?.errorMessage),
		volumes,
		isChecked: (volume: ProjectVolume) => projectVolumeChecked(volume, overrides),
		isSelectable: projectVolumeSelectable,
		setChecked: (volume: ProjectVolume, checked: boolean) =>
			setOverrides((o) => ({ ...o, [volume.key]: checked })),
		stopContainers,
		setStopContainers,
		destination,
		setDestination,
		storageOptions: projectBackupStorageOptions(destinations.length > 0),
		s3ID,
		setS3ID,
		destinations,
		needsS3,
		busy,
		canSubmit: current?.options !== undefined && !busy && (!needsS3 || s3ID !== ''),
		submit: () => void submit(),
		cancel: dismiss
	};
}

export type ProjectBackupCreateModel = ReturnType<typeof useProjectBackupCreate>;
