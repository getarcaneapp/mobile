import { useAdvancedFeatures } from '@/core/advanced-features';
import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking } from 'react-native';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { Permission } from '@/sdk/models/role/Permission';
import { withCleanup } from '@/core/with-cleanup';
import { settingsPayloads } from '@/features/settings/shared/settings-routes';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { nonEmptyResourceValue } from '@/ui/components/resource-detail.types';
import type { ActionButtonItem } from '@/ui/components/toolbar';
import { showToast, Toasts } from '@/ui/toast';

import {
	DynamicResource,
	escapedPathComponent,
	sendRequest
} from '../dynamic-resources/dynamic-resource';
import { useDynamicResourceNavigation } from '../dynamic-resources/dynamic-resource-routes';
import { GitOpsSyncDetails } from './gitops-sync-details';
import {
	gitOpsSyncEditConfig,
	gitOpsSyncEditFields,
	type GitOpsSyncPayload
} from './gitops-routes';

export function useGitOpsSyncDetail() {
	const nav = useDynamicResourceNavigation();
	const accent = useAccentColor();
	const [advanced] = useAdvancedFeatures();
	const params = useLocalSearchParams<{ id?: string; envID?: string; token?: string }>();
	const [payload] = useState(() => settingsPayloads.get<GitOpsSyncPayload>(params.token));
	const syncID = payload?.resource.id ?? params.id ?? '';
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const environmentID = payload?.environmentID ?? params.envID ?? activeEnvironmentID;
	const onChange = payload?.onChange;

	const [sync, setSync] = useState(() =>
		payload
			? GitOpsSyncDetails.fromResource(payload.resource)
			: GitOpsSyncDetails.fromValues({}, syncID)
	);
	const [resource, setResource] = useState<DynamicResource>();
	const [runningActionID, setRunningActionID] = useState<string>();
	const environmentName = useEnvironmentsStore((s) => s.displayName(environmentID));
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canSync = usePermission(Permission.GitOps.sync, environmentID);
	const canRead = usePermission(Permission.GitOps.read, environmentID);

	const syncPath = useCallback(() => {
		const client = useClientManager.getState().client;
		return client?.rest.environmentPath(
			environmentID,
			`gitops-syncs/${escapedPathComponent(sync.id)}`
		);
	}, [environmentID, sync.id]);

	const reload = useCallback(async () => {
		const client = useClientManager.getState().client;
		const path = syncPath();
		if (!client || path === undefined) return;
		try {
			const loaded = await client.rest.get(path, { decode: DynamicResource.decode });
			setResource(loaded);
			setSync(GitOpsSyncDetails.fromResource(loaded));
		} catch (error) {
			if (!isCancellation(error)) showToast(Toasts.error(friendlyErrorMessage(error)));
		}
	}, [syncPath]);

	useEffect(() => {
		void reload();
	}, [reload]);

	const isBackup = GitOpsSyncDetails.isBackup(sync);

	const performSync = async (changedFilesOnly = false) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setRunningActionID(changedFilesOnly ? 'sync-changed' : 'sync');
		const runSync = async () => {
			const result = await client.gitops.performSync({
				id: sync.id,
				envID: environmentID,
				changedFilesOnly
			});
			if (result.success && result.skipped) {
				showToast(Toasts.success(nonEmptyResourceValue(result.message) ?? 'No files changed'));
			} else if (result.success) {
				showToast(Toasts.success(isBackup ? 'Backup completed' : 'Sync completed'));
			} else {
				showToast(Toasts.error(nonEmptyResourceValue(result.error) ?? result.message));
			}
		};
		try {
			await runSync();
		} catch (error) {
			showToast(Toasts.error(friendlyErrorMessage(error)));
		}
		await reload();
		onChange?.();
		setRunningActionID(undefined);
	};

	const checkDrift = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setRunningActionID('drift');
		const check = async () => {
			const status = await client.gitops.getSyncStatus({
				id: sync.id,
				envID: environmentID,
				checkDrift: true
			});
			const drift = GitOpsSyncDetails.driftFromValue(status.drift);
			if (drift === undefined) {
				showToast(Toasts.error('Drift checks aren’t available for this sync'));
				return;
			}
			setSync((current) => ({ ...current, drift }));
			showToast(Toasts.success(GitOpsSyncDetails.driftPresentation(drift.status).label));
			onChange?.();
		};
		await check().catch((error) => showToast(Toasts.error(friendlyErrorMessage(error))));
		setRunningActionID(undefined);
	};

	const deleteSync = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setRunningActionID('delete');
		const remove = async () => {
			await client.gitops.deleteSync({ id: sync.id, envID: environmentID });
			showToast(Toasts.success(isBackup ? 'Backup stopped' : 'Sync deleted'));
			onChange?.();
			nav.back();
		};
		await withCleanup(
			async () => {
				try {
					await remove();
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
			},
			() => setRunningActionID(undefined)
		);
	};

	const presentEdit = () => {
		if (!resource) return;
		const config = gitOpsSyncEditConfig;
		nav.openForm({
			title: config.title,
			fields: gitOpsSyncEditFields(resource.values, sync),
			initial: resource,
			onSubmit: async (body) => {
				const client = useClientManager.getState().client;
				const path = syncPath();
				if (!client || path === undefined) return;
				await sendRequest(client, path, config.method, body);
				showToast(Toasts.success('Sync updated'));
				onChange?.();
				await reload();
			}
		});
	};

	const openURL = (url: string) => void Linking.openURL(url).catch(() => {});

	const copy = (value: string) => {
		void Clipboard.setStringAsync(value);
		showToast(Toasts.copied());
	};

	const openProject = () => {
		if (sync.projectID === undefined) return;
		nav.push(`project/${encodeURIComponent(sync.projectID)}`, {
			envID: environmentID,
			name: sync.projectName
		});
	};

	const repositoryWebURL = GitOpsSyncDetails.repositoryWebURL(sync);

	const syncAction: ActionButtonItem = isBackup
		? {
				id: 'sync',
				title: 'Back Up Now',
				systemImage: 'arrow.up.circle',
				tint: accent,
				action: () => void performSync()
			}
		: {
				id: 'sync',
				title: 'Sync Now',
				systemImage: 'arrow.triangle.2.circlepath',
				tint: accent,
				action: () => void performSync()
			};

	const showsDrift = isV3 && GitOpsSyncDetails.supportsDrift(sync);
	const overflowActions: ActionButtonItem[] = [];
	if (isV3 && canSync && GitOpsSyncDetails.supportsChangedFilesOnly(sync)) {
		overflowActions.push({
			id: 'sync-changed',
			title: 'Sync Changed Files',
			systemImage: 'arrow.triangle.2.circlepath.circle',
			tint: accent,
			action: () => void performSync(true)
		});
	}
	if (showsDrift && canRead) {
		overflowActions.push({
			id: 'drift',
			title: 'Check Drift',
			systemImage: 'doc.text.magnifyingglass',
			tint: accent,
			action: () => void checkDrift()
		});
	}
	if (repositoryWebURL !== undefined) {
		overflowActions.push({
			id: 'open-repository',
			title: 'Open Repository',
			systemImage: 'arrow.up.right.square',
			tint: accent,
			action: () => openURL(repositoryWebURL)
		});
	}
	if (advanced && !isBackup && resource !== undefined) {
		overflowActions.push({
			id: 'edit',
			title: 'Edit',
			systemImage: 'pencil',
			tint: accent,
			action: presentEdit
		});
	}
	overflowActions.push(
		isBackup
			? {
					id: 'delete',
					title: 'Stop Backing Up',
					systemImage: 'xmark.circle',
					tint: systemColors.red,
					role: 'destructive',
					confirmationMessage:
						'Arcane stops backing this project up to Git. Local files and the repository history are kept.',
					action: () => void deleteSync()
				}
			: {
					id: 'delete',
					title: 'Delete Sync',
					systemImage: 'trash',
					tint: systemColors.red,
					role: 'destructive',
					confirmationMessage:
						'This removes the sync configuration. The project and its files are kept.',
					action: () => void deleteSync()
				}
	);

	return {
		sync,
		isBackup,
		pushesToGit: GitOpsSyncDetails.pushesToGit(sync),
		modeDescription: isBackup
			? 'Backs up to Git'
			: GitOpsSyncDetails.isBidirectional(sync)
				? 'Syncs with Git'
				: 'Deploys from Git',
		modeIcon: isBackup
			? 'arrow.up.doc.fill'
			: GitOpsSyncDetails.isBidirectional(sync)
				? 'arrow.triangle.2.circlepath'
				: 'arrow.triangle.merge',
		status: GitOpsSyncDetails.statusPresentation(sync),
		syncStatus: GitOpsSyncDetails.syncStatusPresentation(sync.lastSyncStatus),
		drift: showsDrift ? sync.drift : undefined,
		driftStatus: GitOpsSyncDetails.driftPresentation(sync.drift?.status),
		backupStatus: GitOpsSyncDetails.backupStatePresentation(sync.backupState),
		visibleError: GitOpsSyncDetails.visibleError(sync),
		backupFailureDescription: GitOpsSyncDetails.backupFailureDescription(sync),
		targetLabel: GitOpsSyncDetails.targetLabel(sync),
		shortCommit: GitOpsSyncDetails.shortCommit(sync),
		commitURL: GitOpsSyncDetails.commitURL(sync),
		syncIntervalDescription: GitOpsSyncDetails.syncIntervalDescription(sync),
		redeployDescription: GitOpsSyncDetails.redeployDescription(sync),
		projectLinks: sync.projectID !== undefined && !GitOpsSyncDetails.isSwarmStack(sync),
		repositoryWebURL,
		environmentName,
		runningActionID,
		syncAction,
		overflowActions,
		reload,
		openURL,
		copy,
		openProject
	};
}

export type GitOpsSyncDetailModel = ReturnType<typeof useGitOpsSyncDetail>;
