import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { useAdvancedFeatures } from '@/core/advanced-features';
import { hasPermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { ArcaneError } from '@/sdk/errors/ArcaneError';
import type { ContainerDetails } from '@/sdk/models/container/ContainerDetails';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import { ImageUpdateInfo } from '@/sdk/models/image/ImageUpdateInfo';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useContainerDeploymentStore } from '@/stores/container-deployment-store';
import { useEnvironmentName } from '@/stores/environments-store';
import { useResourceVersion } from '@/stores/resource-mutation-store';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import * as Clipboard from 'expo-clipboard';
import type { ResourceMetadataItem } from '@/ui/components/resource-detail.types';
import type { ActionButtonItem } from '@/ui/components/toolbar';
import { showToast, Toasts } from '@/ui/toast';

import {
	containersChanged,
	lifecycleSuccessTitle,
	runLifecycle,
	type ContainerLifecycleAction
} from './container-actions';
import { uptimeText } from './container-detail-logic';
import { orderedContainerMenu, type ContainerMenuActionID } from './container-menu';
import { boundedContainerInspectWithAutoUpdate } from './container-inspect';
import { attachConfirmation, attachSupport } from './terminal-mode';
import {
	capitalized,
	containerDisplayName,
	containerIsRunning,
	containerStatusText,
	placeholderSummary,
	themedIconUrl,
	trimSlashes
} from './container-model';
import { containerCache, useContainerNavigation } from './container-routes';
import { downloadAndShare } from './share-file';

type ContainerMenuItem = ActionButtonItem & { id: ContainerMenuActionID };

export type DetailTab = 'overview' | 'stats' | 'logs' | 'processes';

export const detailTabs = (): {
	value: DetailTab;
	title: string;
	systemImage: string;
	tint: string;
}[] => [
	{
		value: 'overview',
		title: 'Overview',
		systemImage: 'info.circle.fill',
		tint: systemColors.purple
	},
	{ value: 'stats', title: 'Stats', systemImage: 'chart.xyaxis.line', tint: systemColors.blue },
	{ value: 'logs', title: 'Logs', systemImage: 'text.alignleft', tint: systemColors.teal },
	{
		value: 'processes',
		title: 'Processes',
		systemImage: 'list.number',
		tint: systemColors.orange
	}
];

const nonEmpty = (value?: string) => (value ? value : undefined);

type DetailLoad =
	| {
			kind: 'loaded';
			details: ContainerDetails;
			autoUpdateEnabled?: boolean;
			replacement?: ContainerSummary;
	  }
	| { kind: 'missing' }
	| { kind: 'failed'; message: string };

async function findReplacement(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	name: string
): Promise<ContainerSummary | undefined> {
	if (name === '') return undefined;
	const response = await client.containers.list({
		envID: environmentID,
		query: { search: name, limit: 50 },
		includeInternal: true,
		includeHidden: true
	});
	return response.data.find((item) => containerDisplayName(item) === name);
}

async function loadContainerDetails(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	containerID: string,
	name: string
): Promise<DetailLoad> {
	try {
		const loaded = await boundedContainerInspectWithAutoUpdate(client, environmentID, containerID);
		return { kind: 'loaded', ...loaded };
	} catch (error) {
		if (!(error instanceof ArcaneError) || error.kind !== 'notFound')
			return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
	try {
		const replacement = await findReplacement(client, environmentID, name);
		if (!replacement || replacement.id === containerID) return { kind: 'missing' };
		const loaded = await boundedContainerInspectWithAutoUpdate(
			client,
			environmentID,
			replacement.id
		);
		return { kind: 'loaded', ...loaded, replacement };
	} catch (error) {
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function deleteContainerRequest(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	containerID: string
): Promise<boolean> {
	try {
		await client.rest.deleteVoid(
			client.rest.environmentPath(environmentID, `containers/${containerID}`)
		);
		containersChanged(environmentID);
		showToast(Toasts.success('Container removed'));
		return true;
	} catch (error) {
		showToast(Toasts.error(friendlyErrorMessage(error)));
		return false;
	}
}

export function useContainerDetail(environmentID: EnvironmentID, initialID: string) {
	const nav = useContainerNavigation();
	const accent = useAccentColor();
	const [container, setContainer] = useState<ContainerSummary>(
		() => containerCache.summary(environmentID, initialID) ?? placeholderSummary(initialID)
	);
	const [details, setDetails] = useState<ContainerDetails | undefined>(() =>
		containerCache.details(environmentID, initialID)
	);
	const [detailsLoadedAt, setDetailsLoadedAt] = useState(() => Date.now());
	const [isLoading, setIsLoading] = useState(false);
	const [loadError, setLoadError] = useState<string>();
	const loadRequest = useRef(0);
	const [isActioning, setIsActioning] = useState(false);
	const [runningActionID, setRunningActionID] = useState<string>();
	const [chosenTab, setSelectedTab] = useState<DetailTab>('overview');
	const [autoUpdateEnabled, setAutoUpdateEnabled] = useState<boolean>();
	const [isSavingAutoUpdate, setIsSavingAutoUpdate] = useState(false);
	useClientManager((s) => s.accessGeneration);
	const canAutoUpdate = useClientManager(() =>
		hasPermission(Permission.Containers.autoUpdate, environmentID)
	);
	const [advanced] = useAdvancedFeatures();
	const canEditPermission = useClientManager(() => hasPermission('containers:edit', environmentID));
	const canEdit = advanced && canEditPermission;
	const canCommit = useClientManager(() => hasPermission('images:commit', environmentID));
	const canKill = useClientManager(() => hasPermission('containers:kill', environmentID));
	const canExec = useClientManager(() => hasPermission(Permission.Containers.exec, environmentID));
	const apiGeneration = useClientManager((s) => s.apiGeneration);

	const containerRef = useRef(container);
	useLayoutEffect(() => {
		containerRef.current = container;
	});
	const nameRef = useRef('');
	const removing = useRef(false);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const showError = (error: unknown) => showToast(Toasts.error(friendlyErrorMessage(error)));

	const loadDetails = useCallback(async () => {
		const request = ++loadRequest.current;
		const client = useClientManager.getState().client;
		if (!client) {
			setIsLoading(false);
			setLoadError('Not connected to a server.');
			return;
		}
		setLoadError(undefined);
		const requestedID = containerRef.current.id;
		const { clientGeneration, cacheSessionIdentity } = useClientManager.getState();
		setIsLoading(true);
		const result = await withCleanup(
			() => loadContainerDetails(client, environmentID, requestedID, nameRef.current),
			() => {
				if (request === loadRequest.current) setIsLoading(false);
			}
		);
		if (
			request !== loadRequest.current ||
			requestedID !== containerRef.current.id ||
			clientGeneration !== useClientManager.getState().clientGeneration ||
			cacheSessionIdentity !== useClientManager.getState().cacheSessionIdentity
		)
			return;
		if (removing.current || !mounted.current) return;
		if (result.kind === 'missing') {
			showToast(Toasts.error('Container no longer exists'));
			if (mounted.current && nav.router.canGoBack()) nav.router.back();
			return;
		}
		if (result.kind === 'failed') {
			setLoadError(result.message);
			return;
		}
		if (result.replacement) {
			containerCache.setSummary(environmentID, result.replacement);
			containerRef.current = result.replacement;
			setContainer(result.replacement);
		}
		containerCache.setDetails(environmentID, result.details);
		setDetails(result.details);
		setDetailsLoadedAt(Date.now());
		setAutoUpdateEnabled(result.autoUpdateEnabled);
	}, [environmentID, nav.router]);

	useFocusEffect(
		useCallback(() => {
			void loadDetails();
		}, [loadDetails])
	);
	const mutationVersion = useResourceVersion('containers', environmentID);
	const firstVersion = useRef(mutationVersion);
	useEffect(() => {
		if (firstVersion.current === mutationVersion) return;
		firstVersion.current = mutationVersion;
		void loadDetails();
	}, [mutationVersion, loadDetails]);

	const statusString = details?.state.status ?? container.status;
	const isRunning = details?.state.running ?? containerIsRunning(container);
	const isPaused = statusString.toLowerCase() === 'paused';
	const attach = attachSupport(apiGeneration, details?.config);
	const displayedName = (() => {
		const trimmed = trimSlashes(details?.name ?? '');
		return trimmed !== '' ? trimmed : containerDisplayName(container);
	})();
	useLayoutEffect(() => {
		nameRef.current = displayedName;
	});
	const headerIconUrl = (isDark: boolean) =>
		(details ? themedIconUrl(details, isDark) : undefined) ?? themedIconUrl(container, isDark);
	const availableTabs = detailTabs().filter(
		(tab) => tab.value !== 'processes' || (isRunning && !isPaused)
	);
	const selectedTab = availableTabs.some((tab) => tab.value === chosenTab) ? chosenTab : 'overview';

	const statusIndicatorColor =
		statusString.toLowerCase() === 'running'
			? systemColors.green
			: statusString.toLowerCase() === 'paused'
				? systemColors.orange
				: undefined;

	const environmentName = useEnvironmentName(environmentID);

	const performAction = async (action: ContainerLifecycleAction, actionID?: string) => {
		if (!useClientManager.getState().client) return;
		setIsActioning(true);
		setRunningActionID(actionID);
		await withCleanup(
			async () => {
				try {
					if (!(await runLifecycle(action, environmentID, container.id))) return;
					containersChanged(environmentID);
					await loadDetails();
					showToast(Toasts.success(lifecycleSuccessTitle[action]));
				} catch (error) {
					showError(error);
				}
			},
			() => {
				setIsActioning(false);
				setRunningActionID(undefined);
			}
		);
	};

	const deleteContainer = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsActioning(true);
		const deletedID = container.id;
		removing.current = true;
		const deleted = await withCleanup(
			() => deleteContainerRequest(client, environmentID, deletedID),
			() => setIsActioning(false)
		);
		if (!deleted) removing.current = false;
		if (
			deleted &&
			mounted.current &&
			containerRef.current.id === deletedID &&
			nav.router.canGoBack()
		)
			nav.router.back();
	};

	const downloadLogs = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		try {
			const request = await client.containers.downloadLogsDownloadRequest({
				envID: environmentID,
				id: container.id
			});
			await downloadAndShare(request, `container-${container.id.slice(0, 12)}-logs.log`);
		} catch (error) {
			showError(error);
		}
	};

	const setAutoUpdate = async (enabled: boolean) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const previous = autoUpdateEnabled;
		setAutoUpdateEnabled(enabled);
		setIsSavingAutoUpdate(true);
		const save = async () => {
			await client.containers.setAutoUpdate({ envID: environmentID, id: container.id, enabled });
			containersChanged(environmentID);
			showToast(Toasts.success(enabled ? 'Auto-update enabled' : 'Auto-update disabled'));
		};
		await withCleanup(
			async () => {
				try {
					await save();
				} catch (error) {
					setAutoUpdateEnabled(previous);
					showError(error);
				}
			},
			() => setIsSavingAutoUpdate(false)
		);
	};

	const switchToContainer = (id: string) => {
		setContainer(placeholderSummary(id));
		setDetails(undefined);
		setSelectedTab('overview');
		containerRef.current = placeholderSummary(id);
		void loadDetails();
	};

	const startDeployment = (kind: 'containerRedeploy' | 'containerUpdate') => {
		const sourceID = container.id;
		return useContainerDeploymentStore.getState().start({
			kind,
			envID: environmentID,
			targetID: sourceID,
			targetName: displayedName,
			environmentName,
			updateTargets: kind === 'containerUpdate' ? [{ id: sourceID, name: displayedName }] : [],
			onRecreated: (id) => {
				if (id !== sourceID && mounted.current && containerRef.current.id === sourceID)
					switchToContainer(id);
			}
		});
	};

	const openEdit = () => nav.openConfiguration(environmentID, container.id, switchToContainer);

	const actionPrimary: ActionButtonItem = isPaused
		? {
				id: 'unpause',
				title: 'Unpause',
				systemImage: 'play.fill',
				tint: systemColors.green,
				action: () => void performAction('unpause', 'unpause')
			}
		: isRunning
			? {
					id: 'stop',
					title: 'Stop',
					systemImage: 'stop.fill',
					tint: systemColors.red,
					role: 'destructive',
					dismissOnConfirm: false,
					action: () => void performAction('stop', 'stop')
				}
			: {
					id: 'start',
					title: 'Start',
					systemImage: 'play.fill',
					tint: systemColors.green,
					action: () => void performAction('start', 'start')
				};

	const currentUpdateInfo = details?.updateInfo ?? container.updateInfo;
	const updateBlockedReason = ImageUpdateInfo.blockedReason(currentUpdateInfo);
	const actionSecondary: ContainerMenuItem[] = [
		...(currentUpdateInfo?.hasUpdate === true && updateBlockedReason === undefined && canAutoUpdate
			? [
					{
						id: 'update' as const,
						title: 'Update',
						systemImage: 'arrow.up.circle.fill',
						tint: systemColors.blue,
						action: () => startDeployment('containerUpdate')
					}
				]
			: []),
		...(isRunning && !isPaused
			? [
					{
						id: 'restart' as const,
						title: 'Restart',
						systemImage: 'arrow.clockwise',
						tint: systemColors.orange,
						action: () => void performAction('restart', 'restart')
					},
					{
						id: 'pause' as const,
						title: 'Pause',
						systemImage: 'pause.fill',
						tint: systemColors.orange,
						action: () => void performAction('pause', 'pause')
					}
				]
			: []),
		{
			id: 'redeploy',
			title: 'Redeploy',
			systemImage: 'arrow.triangle.2.circlepath',
			tint: accent,
			action: () => startDeployment('containerRedeploy')
		}
	];

	const actionOverflow: ContainerMenuItem[] = [
		{
			id: 'inspect',
			title: 'Inspect',
			systemImage: 'doc.text.magnifyingglass',
			tint: accent,
			action: () => nav.openSubpage('inspect', environmentID, container.id)
		},
		{
			id: 'download-logs',
			title: 'Download Logs',
			systemImage: 'square.and.arrow.down',
			tint: accent,
			action: () => void downloadLogs()
		},
		...(canEdit
			? [
					{
						id: 'edit' as const,
						title: 'Edit',
						systemImage: 'slider.horizontal.3',
						tint: accent,
						action: openEdit
					}
				]
			: []),
		...(canCommit
			? [
					{
						id: 'commit' as const,
						title: 'Commit to Image',
						systemImage: 'square.3.layers.3d.top.filled',
						tint: accent,
						action: () => nav.openSubpage('commit', environmentID, container.id)
					}
				]
			: []),
		...(isRunning && !isPaused
			? [
					{
						id: 'terminal' as const,
						title: 'Terminal',
						systemImage: 'terminal.fill',
						tint: accent,
						action: () => nav.openTerminal(environmentID, container.id, displayedName)
					},
					...(attach && canExec
						? [
								{
									id: 'attach' as const,
									title: 'Attach',
									systemImage: 'link',
									tint: accent,
									confirmationMessage: attachConfirmation(attach),
									action: () => nav.openTerminal(environmentID, container.id, displayedName, attach)
								}
							]
						: [])
				]
			: []),
		...(isRunning && canKill
			? [
					{
						id: 'kill' as const,
						title: 'Kill',
						systemImage: 'bolt.fill',
						tint: systemColors.red,
						role: 'destructive' as const,
						confirmationMessage:
							'This sends SIGKILL and stops the container immediately without a graceful shutdown.',
						dismissOnConfirm: false,
						action: () => void performAction('kill', 'kill')
					}
				]
			: []),
		{
			id: 'delete',
			title: 'Delete',
			systemImage: 'trash',
			tint: systemColors.red,
			role: 'destructive',
			confirmationMessage: 'This will permanently delete the container and cannot be undone.',
			action: () => void deleteContainer()
		}
	];

	const metadata: ResourceMetadataItem[] = details
		? (() => {
				const primaryAddress =
					Object.entries(details.networkSettings.networks)
						.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
						.map(([, endpoint]) => nonEmpty(endpoint.ipAddress))
						.find((value) => value !== undefined) ?? 'Unavailable';
				return [
					{
						label: 'Uptime / Status',
						value: details.state.running
							? (uptimeText(details.state.startedAt, detailsLoadedAt) ??
								(containerIsRunning(container)
									? nonEmpty(containerStatusText(container.status))
									: undefined) ??
								capitalized(statusString))
							: capitalized(statusString),
						systemImage: 'clock'
					},
					{ label: 'Address', value: primaryAddress, systemImage: 'network', monospaced: true },

					...(updateBlockedReason !== undefined
						? [
								{
									label: 'Update Blocked',
									value: updateBlockedReason,
									systemImage: 'exclamationmark.shield.fill',
									tint: systemColors.orange
								}
							]
						: [])
				];
			})()
		: [];

	return {
		environmentID,
		environmentName,
		container,
		details,
		loadError,
		copyAddress: async (address: string) => {
			try {
				await Clipboard.setStringAsync(address);
				showToast(Toasts.copied('Address copied'));
			} catch (error) {
				showError(error);
			}
		},
		isLoading,
		isActioning,
		runningActionID,
		selectedTab,
		setSelectedTab,
		availableTabs,
		statusString,
		isRunning,
		isPaused,
		displayedName,
		headerIconUrl,
		statusIndicatorColor,
		metadata,
		autoUpdateEnabled,
		canAutoUpdate,
		isSavingAutoUpdate,
		setAutoUpdate: (enabled: boolean) => void setAutoUpdate(enabled),
		loadDetails,
		toolbar: {
			primary: actionPrimary,
			overflow: orderedContainerMenu([...actionSecondary, ...actionOverflow])
		},
		openSubpage: nav.openSubpage,
		openLogsFullScreen: (storeToken: string) =>
			nav.openLogs(environmentID, container.id, displayedName, storeToken)
	};
}

export type ContainerDetailModel = ReturnType<typeof useContainerDetail>;
