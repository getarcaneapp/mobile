import { Directory, File } from 'expo-file-system';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { downloadFile } from '@/core/networking/download-file';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type {
	ExportProjectArchive,
	ProjectExportOptions,
	ProjectVolume
} from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';
import { formErrorOr, useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import { makeTemporaryDirectory, removeItem } from '@/features/volumes/volume-support';

import {
	exportedArchiveFileName,
	projectVolumeChecked,
	selectedProjectVolumeKeys,
	type VolumeOverrides
} from './project-backup-model';

type Loaded = { key: string; options?: ProjectExportOptions; errorMessage?: string };

async function loadExportOptions(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string
): Promise<Omit<Loaded, 'key'>> {
	try {
		return {
			options: await client.projectBackups.exportOptions({ envID: environmentID, projectID })
		};
	} catch (error) {
		return { errorMessage: isCancellation(error) ? undefined : friendlyErrorMessage(error) };
	}
}

type ExportOutcome =
	| { kind: 'ready'; file: File; directory: Directory }
	| { kind: 'failed'; message: string }
	| { kind: 'cancelled' };

async function exportArchive(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	projectName: string,
	request: ExportProjectArchive,
	signal: AbortSignal,
	onDownloading: () => void
): Promise<ExportOutcome> {
	let directory: Directory | undefined;
	try {
		const session = await client.projectBackups.exportArchive({
			envID: environmentID,
			projectID,
			request
		});
		onDownloading();
		const downloadRequest = await client.projectBackups.exportDownloadRequest({
			envID: environmentID,
			session
		});
		directory = makeTemporaryDirectory();
		const target = new File(directory, exportedArchiveFileName(session.filename, projectName));
		const file = await downloadFile(downloadRequest, target, signal);
		void client.uploads
			.delete({ envID: environmentID, kind: session.kind, id: session.id })
			.catch(() => undefined);
		return { kind: 'ready', file, directory };
	} catch (error) {
		removeItem(directory);
		if (isCancellation(error)) return { kind: 'cancelled' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function shareArchive(file: File) {
	try {
		await Sharing.shareAsync(file.uri, {
			mimeType: 'application/gzip',
			UTI: 'org.gnu.gnu-zip-archive',
			dialogTitle: file.name
		});
	} catch (error) {
		showToast(Toasts.error(friendlyErrorMessage(error)));
	}
}

export type ProjectExportPhase = 'idle' | 'exporting' | 'downloading' | 'ready';

export function useProjectExport() {
	const router = useRouter();
	const {
		id = '',
		envID = '0',
		name = ''
	} = useLocalSearchParams<{ id?: string; envID?: string; name?: string }>();
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const canBackupVolumes = usePermission('volumes:backup', envID);
	const canDown = usePermission('projects:down', envID);
	const canDeploy = usePermission('projects:deploy', envID);
	const canStop = canDown && canDeploy;
	const key = `${generation}:${envID}:${id}`;
	const [loaded, setLoaded] = useState<Loaded>();
	const [overrides, setOverrides] = useState<VolumeOverrides>({});
	const [stopOverride, setStopOverride] = useState<boolean>();
	const [phase, setPhase] = useState<ProjectExportPhase>('idle');
	const [archive, setArchive] = useState<{ file: File; directory: Directory }>();
	const [exportError, setExportError] = useFormError();
	const controllerRef = useRef<AbortController | undefined>(undefined);

	useEffect(() => () => controllerRef.current?.abort(), []);

	const load = useEffectEvent(async (isCancelled: () => boolean) => {
		if (!client) return;
		const result = await loadExportOptions(client, envID, id);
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

	useEffect(() => () => removeItem(archive?.directory), [archive]);

	const current = loaded?.key === key ? loaded : undefined;
	const options = current?.options;
	const volumes: ProjectVolume[] = options?.volumes ?? [];
	const selectable = (volume: ProjectVolume) => canBackupVolumes && volume.included;
	const selected = selectedProjectVolumeKeys(volumes, overrides, selectable);
	const showsStop = (options?.running ?? false) && selected.length > 0;
	const stopProject = showsStop && canStop && (stopOverride ?? true);
	const working = phase === 'exporting' || phase === 'downloading';

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const start = async () => {
		if (!client || !options || working) return;
		setExportError(undefined);
		const controller = new AbortController();
		controllerRef.current = controller;
		setPhase('exporting');
		const outcome = await withCleanup(
			() =>
				exportArchive(
					client.withSignal(controller.signal),
					envID,
					id,
					name,
					{ volumes: selected, stopProject },
					controller.signal,
					() => setPhase('downloading')
				),
			() => setPhase((p) => (p === 'ready' ? p : 'idle'))
		);
		if (outcome.kind === 'ready') {
			setArchive({ file: outcome.file, directory: outcome.directory });
			setPhase('ready');
			showToast(Toasts.success(`Exported ${name}`));
			await shareArchive(outcome.file);
		} else if (outcome.kind === 'failed') {
			setExportError(outcome.message);
		}
	};

	return {
		projectName: name,
		isLoading: current === undefined,
		loadFailed: current?.errorMessage !== undefined,
		formError: formErrorOr(exportError, current?.errorMessage),
		volumes,
		canBackupVolumes,
		isSelectable: selectable,
		isChecked: (volume: ProjectVolume) => projectVolumeChecked(volume, overrides, selectable),
		setChecked: (volume: ProjectVolume, checked: boolean) =>
			setOverrides((o) => ({ ...o, [volume.key]: checked })),
		showsStop,
		canStop,
		stopProject,
		setStopProject: (value: boolean) => setStopOverride(value),
		phase,
		working,
		statusText:
			phase === 'exporting'
				? 'Packaging the project on the server…'
				: phase === 'downloading'
					? 'Downloading archive…'
					: undefined,
		archiveName: archive?.file.name,
		canExport: options !== undefined && !working,
		export: () => void start(),
		share: () => {
			if (archive) void shareArchive(archive.file);
		},
		cancel: dismiss
	};
}

export type ProjectExportModel = ReturnType<typeof useProjectExport>;
