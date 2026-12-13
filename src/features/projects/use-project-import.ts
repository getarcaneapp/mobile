import { File } from 'expo-file-system';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { pickedFileName } from '@/core/picked-file-name';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UploadProgress } from '@/sdk/models/upload/UploadSession';
import type { UploadFileSource } from '@/sdk/services/UploadsService';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import { showToast, Toasts } from '@/ui/toast';

import { isProjectArchiveName, projectNameFromArchive } from './project-backup-model';

async function readRange(file: File, offset: number, count: number): Promise<Uint8Array> {
	const handle = file.open();
	try {
		handle.offset = offset;
		const out = new Uint8Array(count);
		let filled = 0;
		while (filled < count) {
			const bytes = await handle.readBytes(count - filled);
			if (bytes.byteLength === 0) break;
			out.set(bytes, filled);
			filled += bytes.byteLength;
		}
		return filled === count ? out : out.slice(0, filled);
	} finally {
		handle.close();
	}
}

function archiveSource(file: File, name: string): UploadFileSource {
	return { name, size: file.size, read: (offset, count) => readRange(file, offset, count) };
}

type PickOutcome =
	| { kind: 'picked'; file: File }
	| { kind: 'cancelled' }
	| { kind: 'failed'; message: string };

async function pickArchive(): Promise<PickOutcome> {
	try {
		const result = await File.pickFileAsync();
		if (result.canceled) return { kind: 'cancelled' };
		return { kind: 'picked', file: result.result };
	} catch (error) {
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

type ImportOutcome =
	| { kind: 'imported'; name: string }
	| { kind: 'failed'; message: string }
	| { kind: 'cancelled' };

async function importArchive(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	file: File,
	fileName: string,
	name: string,
	start: boolean,
	onProgress: (progress: UploadProgress) => void,
	onImporting: () => void
): Promise<ImportOutcome> {
	let uploadID: string | undefined;
	try {
		uploadID = await client.uploads.uploadFile({
			envID: environmentID,
			kind: 'project-archive',
			file: archiveSource(file, fileName),
			onProgress
		});
		onImporting();
		const created = await client.projectBackups.importArchive({
			envID: environmentID,
			request: { uploadId: uploadID, name, start }
		});
		return { kind: 'imported', name: created.name };
	} catch (error) {
		if (uploadID !== undefined) {
			await client.uploads
				.delete({ envID: environmentID, kind: 'project-archive', id: uploadID })
				.catch(() => undefined);
		}
		if (isCancellation(error)) return { kind: 'cancelled' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

export type ProjectImportPhase = 'idle' | 'uploading' | 'importing';

export function useProjectImport() {
	const router = useRouter();
	const { envID = '0' } = useLocalSearchParams<{ envID?: string }>();
	const client = useClientManager((s) => s.client);
	const canStart = usePermission('projects:deploy', envID);
	const [file, setFile] = useState<{ file: File; name: string; size: number }>();
	const [name, setName] = useState('');
	const [start, setStart] = useState(false);
	const [phase, setPhase] = useState<ProjectImportPhase>('idle');
	const [progress, setProgress] = useState<UploadProgress>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [controller, setController] = useState<AbortController>();

	useEffect(() => {
		const next = new AbortController();
		setController(next);
		return () => next.abort();
	}, []);

	const working = phase !== 'idle';

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const pick = async () => {
		if (working) return;
		const outcome = await pickArchive();
		if (outcome.kind === 'failed') {
			setErrorMessage(outcome.message);
			return;
		}
		if (outcome.kind !== 'picked') return;
		const fileName = pickedFileName(outcome.file);
		if (!isProjectArchiveName(fileName)) {
			setErrorMessage('Choose a .tar.gz archive exported by Arcane.');
			return;
		}
		setErrorMessage(undefined);
		setFile({ file: outcome.file, name: fileName, size: outcome.file.size });
		setName((current) => (current.trim() === '' ? projectNameFromArchive(fileName) : current));
	};

	const submit = async () => {
		if (!client || !controller || !file || working || name.trim() === '') return;
		setErrorMessage(undefined);
		setProgress(undefined);
		setPhase('uploading');
		const outcome = await withCleanup(
			() =>
				importArchive(
					client.withSignal(controller.signal),
					envID,
					file.file,
					file.name,
					name.trim(),
					start && canStart,
					setProgress,
					() => setPhase('importing')
				),
			() => setPhase('idle')
		);
		if (outcome.kind === 'imported') {
			useResourceMutationStore.getState().markChanged('projects', envID);
			showToast(Toasts.success(`Imported ${outcome.name}`));
			dismiss();
		} else if (outcome.kind === 'failed') {
			setErrorMessage(outcome.message);
		}
	};

	const percent =
		progress && progress.totalBytes > 0
			? Math.round((progress.bytesDone / progress.totalBytes) * 100)
			: 0;

	return {
		fileName: file?.name,
		fileSize: file ? formatFileBytes(file.size) : undefined,
		name,
		setName,
		canStart,
		start: start && canStart,
		setStart,
		phase,
		working,
		progress: progress && progress.totalBytes > 0 ? progress.bytesDone / progress.totalBytes : 0,
		statusText:
			phase === 'uploading'
				? `Uploading… ${percent}%`
				: phase === 'importing'
					? 'Creating project…'
					: undefined,
		errorMessage,
		canSubmit: !working && file !== undefined && name.trim() !== '' && controller !== undefined,
		pick: () => void pick(),
		submit: () => void submit(),
		cancel: dismiss
	};
}

export type ProjectImportModel = ReturnType<typeof useProjectImport>;
