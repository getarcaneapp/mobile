import { Directory, File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useAdvancedFeatures } from '@/core/advanced-features';
import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { downloadFile } from '@/core/networking/download-file';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ProjectFile } from '@/sdk/models/project/ProjectFiles';
import { Permission } from '@/sdk/models/role/Permission';
import type { VolumeWorkspaceFileContent } from '@/sdk/models/volume/VolumeWorkspace';
import { useClientManager } from '@/stores/client-manager';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { routePayloads, useVolumeNavigation, volumeCache } from './volume-routes';
import {
	makeTemporaryDirectory,
	removeItem,
	shareFile,
	useUnmounted,
	useUnmountSignal,
	VolumeWorkspaceDraft
} from './volume-support';
import { useWorkspaceEntry, workspaceIdentity, WorkspaceStore } from './workspace-store';

export type WorkspaceReviewPayload = {
	latest: VolumeWorkspaceFileContent;
	onKeep: () => void;
};

function loadedDraft(result: VolumeWorkspaceFileContent) {
	return VolumeWorkspaceDraft.load(result.content ?? '');
}

type WorkspaceFileTarget = {
	client: ArcaneClient;
	environmentID: EnvironmentID;
	volumeName: string;
	relativePath: string;
};

async function uploadWorkspaceFile(
	target: WorkspaceFileTarget,
	directory: Directory,
	draft: VolumeWorkspaceDraft,
	revision: string
) {
	const updated = new File(directory, 'updated');
	const baseline = new File(directory, 'baseline');
	updated.create();
	await updated.write(draft.text);
	baseline.create();
	await baseline.write(draft.baseline);
	const result = await target.client.volumes.updateWorkspace({
		envID: target.environmentID,
		name: target.volumeName,
		manifest: {
			fileTreeRevision: revision || undefined,
			fileChanges: [
				{
					operation: 'update_file',
					relativePath: target.relativePath,
					uploadIndex: 0,
					baselineIndex: 1
				}
			]
		},
		files: [updated.uri, baseline.uri]
	});
	return result?.fileTreeRevision ?? '';
}

function saveErrorState(error: unknown) {
	if (isArcaneError(error, 'conflict')) {
		return {
			conflict: true,
			message: 'The server file changed. Review it before saving your draft.'
		};
	}
	return { conflict: false, message: friendlyErrorMessage(error) };
}

async function fetchConflictReview(target: WorkspaceFileTarget, includeTree: boolean) {
	const tree = includeTree
		? await target.client.volumes.workspace({
				envID: target.environmentID,
				name: target.volumeName
			})
		: undefined;
	const latest = await target.client.volumes.workspaceFile({
		envID: target.environmentID,
		name: target.volumeName,
		relativePath: target.relativePath
	});
	return { latest, latestRevision: tree?.fileTreeRevision ?? '' };
}

async function downloadWorkspaceFile(
	target: WorkspaceFileTarget,
	directory: Directory,
	targetName: string,
	signal: AbortSignal | undefined
) {
	const file = new File(directory, targetName);
	const request = await target.client.volumes.downloadWorkspaceFileDownloadRequest({
		envID: target.environmentID,
		name: target.volumeName,
		relativePath: target.relativePath
	});
	return downloadFile(request, file, signal);
}

export function useVolumeWorkspaceFile(
	environmentID: EnvironmentID,
	volumeName: string,
	relativePath: string
) {
	const router = useRouter();
	const nav = useVolumeNavigation();
	const unmounted = useUnmounted();
	const unmountSignal = useUnmountSignal();
	const workspace = useWorkspaceEntry(environmentID, volumeName).workspace;
	const file: ProjectFile = volumeCache.workspaceFile(environmentID, volumeName, relativePath) ?? {
		path: relativePath,
		relativePath,
		name: relativePath.split('/').pop() ?? relativePath,
		isDirectory: false,
		size: 0
	};
	const [revision, setRevision] = useState(() => workspace?.fileTreeRevision ?? '');
	const [content, setContent] = useState<VolumeWorkspaceFileContent>();
	const [draft, setDraft] = useState<VolumeWorkspaceDraft>(VolumeWorkspaceDraft.empty);
	const [loading, setLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [download, setDownload] = useState<{ directory: Directory; file: File }>();
	const downloadRef = useRef(download);
	useLayoutEffect(() => {
		downloadRef.current = download;
	});
	const generation = useClientManager((s) => s.clientGeneration);
	const canUpload = usePermission(Permission.Volumes.upload, environmentID);

	const fileIdentity = () => `${workspaceIdentity(environmentID, volumeName)}|${relativePath}`;
	const [advanced] = useAdvancedFeatures();
	const canEdit =
		advanced && content?.editable === true && content.readOnlyReason === undefined && canUpload;
	const hasChanges = VolumeWorkspaceDraft.hasChanges(draft);
	useUnsavedChanges(hasChanges);

	const load = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const key = `${workspaceIdentity(environmentID, volumeName)}|${relativePath}`;
		const isCurrent = () =>
			!unmounted.current &&
			key === `${workspaceIdentity(environmentID, volumeName)}|${relativePath}`;
		setLoading(true);
		await withCleanup(
			async () => {
				try {
					const result = await client.volumes.workspaceFile({
						envID: environmentID,
						name: volumeName,
						relativePath
					});
					if (!isCurrent()) return;
					setContent(result);
					setDraft(loadedDraft(result));
				} catch (error) {
					if (isCurrent()) setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => {
				if (isCurrent()) setLoading(false);
			}
		);
	}, [environmentID, volumeName, relativePath, unmounted]);

	useEffect(() => {
		void load();
	}, [load, generation]);

	useEffect(() => () => removeItem(downloadRef.current?.directory), []);

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!canEdit || loading || draft.conflict || !client) return;
		const key = fileIdentity();
		const isCurrent = () => !unmounted.current && key === fileIdentity();
		const directory = makeTemporaryDirectory();
		setLoading(true);
		await withCleanup(
			async () => {
				try {
					const nextRevision = await uploadWorkspaceFile(
						{ client, environmentID, volumeName, relativePath },
						directory,
						draft,
						revision
					);
					if (!isCurrent()) return;
					setRevision(nextRevision);
					setDraft((d) => VolumeWorkspaceDraft.load(d.text));
					setErrorMessage(undefined);
					await WorkspaceStore.load(environmentID, volumeName);
					showToast(Toasts.success('File saved'));
				} catch (error) {
					if (!isCurrent()) return;
					const failure = saveErrorState(error);
					if (failure.conflict) setDraft((d) => ({ ...d, conflict: true }));
					setErrorMessage(failure.message);
				}
			},
			() => {
				removeItem(directory);
				if (isCurrent()) setLoading(false);
			}
		);
	};

	const keepLatest = (latest: VolumeWorkspaceFileContent, latestRevision: string) => {
		if (unmounted.current) return;
		setContent(latest);
		setDraft((d) => VolumeWorkspaceDraft.review(d, latest.content ?? ''));
		setRevision(latestRevision);
		setErrorMessage(undefined);
	};

	const reviewConflict = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const key = fileIdentity();
		const isCurrent = () => !unmounted.current && key === fileIdentity();
		const includeTree = revision !== '';
		try {
			const review = await fetchConflictReview(
				{ client, environmentID, volumeName, relativePath },
				includeTree
			);
			if (!isCurrent()) return;
			const payload: WorkspaceReviewPayload = {
				latest: review.latest,
				onKeep: () => keepLatest(review.latest, review.latestRevision)
			};
			nav.openWorkspaceReview(environmentID, volumeName, routePayloads.put(payload));
		} catch (error) {
			if (isCurrent()) setErrorMessage(friendlyErrorMessage(error));
		}
	};

	const reportDownloadError = (key: string, error: unknown) => {
		if (key !== fileIdentity() || isCancellation(error)) return;
		setErrorMessage(friendlyErrorMessage(error));
	};

	const startDownload = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const key = fileIdentity();
		const directory = makeTemporaryDirectory();
		const targetName = file.name.split('/').pop() ?? file.name;
		const isStale = () => unmounted.current || key !== fileIdentity();
		try {
			const target = await downloadWorkspaceFile(
				{ client, environmentID, volumeName, relativePath },
				directory,
				targetName,
				unmountSignal()
			);
			if (isStale()) {
				removeItem(directory);
				return;
			}
			setDownload({ directory, file: target });
		} catch (error) {
			removeItem(directory);
			reportDownloadError(key, error);
		}
	};

	return {
		file,
		content,
		draft,
		setText: (text: string) => setDraft((d) => ({ ...d, text })),
		loading,
		errorMessage,
		canEdit,
		hasChanges,
		readOnlyReason: content?.readOnlyReason?.replaceAll('_', ' '),
		hasText: content?.content !== undefined || content?.editable === true,
		downloaded: download !== undefined,
		canSave: !loading && hasChanges && !draft.conflict,
		save: () => void save(),
		reviewConflict: () => void reviewConflict(),
		download: () => void startDownload(),
		share: () => {
			if (download)
				void shareFile(download.file).catch((error: unknown) =>
					showToast(Toasts.error(friendlyErrorMessage(error)))
				);
		},
		dismiss: () => router.back()
	};
}

export type VolumeWorkspaceFileModel = ReturnType<typeof useVolumeWorkspaceFile>;
