import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { projectGitBackupTitle } from './project-git-backup-model';

import { hasPermission, usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { boundedAPIResponse, RemoteDataLimits } from '@/core/networking/remote-data-limits';
import type { CachedClient } from '@/core/networking/cached-client';
import { cachedClient } from '@/core/networking/use-cached-client';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import {
	ProjectDetails,
	type DeployOptions,
	type RuntimeService
} from '@/sdk/models/project/Project';
import type { ProjectFile } from '@/sdk/models/project/ProjectFiles';
import type { ProjectTag } from '@/sdk/models/project/ProjectTag';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentName, useEnvironmentsStore } from '@/stores/environments-store';
import {
	useProjectDeploymentStore,
	type ProjectDeploymentKind
} from '@/stores/project-deployment-store';
import { useResourceMutationStore, useResourceVersion } from '@/stores/resource-mutation-store';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import type { ActionButtonItem } from '@/ui/components/toolbar';
import { showToast, Toasts } from '@/ui/toast';

import { containerDisplayName, containerIsRunning } from '@/features/containers/container-model';
import { useContainerNavigation } from '@/features/containers/container-routes';
import { useActivityNavigation } from '@/features/activities/activity-routes';
import { Activity } from '@/sdk/models/activity/Activity';
import { useOnChange } from '@/features/containers/hooks';

import {
	ProjectFileWorkspaceHelpers,
	type ManagedProjectFileEntry,
	type ProjectFilesDestination
} from './project-files-model';
import {
	composeOverrideNames,
	containerIDMatches,
	projectComposeFileName,
	projectDisplayName,
	projectIsPartiallyRunning,
	projectIsRunning
} from './project-model';
import { projectCache, useProjectNavigation } from './project-routes';
import { projectTransferTargets } from './project-transfer-model';
import { useProjectTransferSupport } from './project-transfer-support';
import { useProjectBundleActions } from './use-project-bundle-actions';

export type WorkspaceSection = 'configuration' | 'services' | 'metrics' | 'backups' | 'logs';

export type ServiceAction = 'start' | 'stop' | 'restart' | 'remove';

export type RuntimeRow = { id: string; service: RuntimeService; container?: ContainerSummary };

function placeholderProject(id: string, name: string): ProjectDetails {
	return ProjectDetails.make({ id, name, path: '', status: '', createdAt: '', updatedAt: '' });
}

function filterProjectContainers(all: ContainerSummary[], ids: Set<string>): ContainerSummary[] {
	return all
		.filter((container) => [...ids].some((id) => containerIDMatches(container.id, id)))
		.sort((lhs, rhs) => {
			const l = containerIsRunning(lhs);
			const r = containerIsRunning(rhs);
			if (l !== r) return l ? -1 : 1;
			return containerDisplayName(lhs).localeCompare(containerDisplayName(rhs), undefined, {
				sensitivity: 'base'
			});
		});
}

async function runServiceAction(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	action: ServiceAction,
	row: RuntimeRow
): Promise<boolean> {
	const id = row.container?.id;
	switch (action) {
		case 'start':
			if (!id) return false;
			await client.containers.start({ envID: environmentID, id });
			break;
		case 'stop':
			if (!id) return false;
			await client.containers.stop({ envID: environmentID, id });
			break;
		case 'restart':
			await client.projects.restart({
				envID: environmentID,
				projectID,
				services: [row.service.name]
			});
			break;
		case 'remove':
			if (!id) return false;
			await client.containers.delete({ envID: environmentID, id, force: true });
			break;
	}
	return true;
}

async function loadProjectServices(
	client: ArcaneClient,
	cached: CachedClient,
	environmentID: EnvironmentID,
	projectID: string,
	setters: {
		isCurrent: () => boolean;
		setRuntimeServices: (services: RuntimeService[]) => void;
		setProjectContainers: (containers: ContainerSummary[]) => void;
		setServiceError: (message: string | undefined) => void;
	}
) {
	try {
		const runtime = await client.projects.runtime({ envID: environmentID, projectID });
		if (!setters.isCurrent()) return;
		const services = runtime.runtimeServices ?? [];
		setters.setRuntimeServices(services);
		const ids = new Set(
			services.map((s) => s.containerId).filter((id): id is string => id !== undefined && id !== '')
		);
		if (!ids.size) {
			setters.setProjectContainers([]);
			setters.setServiceError(undefined);
			return;
		}
		const all = await cached.getAllPages<ContainerSummary>(
			client.rest.environmentPath(environmentID, 'containers'),
			environmentID,
			async (start, limit, signal) => {
				const response = await client.withSignal(signal).containers.list({
					envID: environmentID,
					query: { start, limit }
				});
				return { items: response.data, pagination: response.pagination };
			}
		);
		if (setters.isCurrent()) {
			setters.setProjectContainers(filterProjectContainers(all, ids));
			setters.setServiceError(undefined);
		}
	} catch (error) {
		if (setters.isCurrent()) setters.setServiceError(friendlyErrorMessage(error));
	}
}

export function useProjectDetail(
	environmentID: EnvironmentID,
	projectID: string,
	initialName = ''
) {
	const router = useRouter();
	const nav = useProjectNavigation();
	const containerNav = useContainerNavigation();
	const accent = useAccentColor();
	const [project] = useState<ProjectDetails>(
		() => projectCache.get(environmentID, projectID) ?? placeholderProject(projectID, initialName)
	);
	const [refreshedProject, setRefreshedProject] = useState<ProjectDetails>();
	const [isLoading, setIsLoading] = useState(false);
	const [isActioning, setIsActioning] = useState(false);
	const [actionStatus, setActionStatus] = useState<string>();
	const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [runningActionID, setRunningActionID] = useState<string>();
	const [projectContainers, setProjectContainers] = useState<ContainerSummary[]>([]);
	const [runtimeServices, setRuntimeServices] = useState<RuntimeService[]>([]);
	const [selectedSection, setWorkspaceSection] = useState<WorkspaceSection>('configuration');
	const [servicesLoading, setServicesLoading] = useState(false);
	const [serviceError, setServiceError] = useState<string>();
	const [fileBrowserFiles, setFileBrowserFiles] = useState<ProjectFile[]>();
	const [fileBrowserLoading, setFileBrowserLoading] = useState(false);
	const [fileBrowserErrorMessage, setFileBrowserErrorMessage] = useState<string>();
	useClientManager((s) => s.accessGeneration);
	const supportsPost26 = useClientManager((s) => s.supportsPost26MobileFeatures);
	const activityNav = useActivityNavigation();
	const permissionCheck = usePermissionCheck();
	const serverURL = useClientManager((s) => s.serverURL);
	const transferUnsupported = useProjectTransferSupport((s) =>
		Boolean(s.unsupportedServers[serverURL])
	);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const hasTransferTargets = useEnvironmentsStore(
		(s) =>
			projectTransferTargets(s.enabledEnvironments(), environmentID, permissionCheck).length > 0
	);

	const currentProject = refreshedProject ?? project;
	const isRunning = projectIsRunning(currentProject);
	const hasBuild = currentProject.hasBuildDirective === true;
	const displayName = projectDisplayName(currentProject);

	const latest = useRef({ projectContainers, fileBrowserFiles, refreshedProject });
	useLayoutEffect(() => {
		latest.current = { projectContainers, fileBrowserFiles, refreshedProject };
	});

	const loadProject = useCallback(async () => {
		const { client, cacheSessionIdentity } = useClientManager.getState();
		if (!client) return;
		if (latest.current.refreshedProject === undefined) setIsLoading(true);
		await withCleanup(
			async () => {
				try {
					const path = client.rest.environmentPath(environmentID, `projects/${projectID}`);
					const result = await boundedAPIResponse(client, path, {
						maximumBytes: RemoteDataLimits.maximumInspectBytes,
						decode: ProjectDetails.decode
					});
					if (cacheSessionIdentity !== useClientManager.getState().cacheSessionIdentity) return;
					setRefreshedProject(result);
					setErrorMessage(undefined);
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	}, [environmentID, projectID]);

	const loadProjectFiles = useCallback(
		async (refresh = false) => {
			const client = useClientManager.getState().client;
			if (!client) return;
			if (latest.current.fileBrowserFiles === undefined) setFileBrowserLoading(true);
			setFileBrowserErrorMessage(undefined);
			await withCleanup(
				async () => {
					try {
						const workspace = await client.projects.workspace({ envID: environmentID, projectID });
						setFileBrowserFiles(workspace.files);
					} catch (error) {
						if (refresh) setFileBrowserErrorMessage(friendlyErrorMessage(error));
						else if (latest.current.fileBrowserFiles === undefined)
							setFileBrowserErrorMessage(friendlyErrorMessage(error));
					}
				},
				() => setFileBrowserLoading(false)
			);
		},
		[environmentID, projectID]
	);

	const servicesGeneration = useRef(0);
	const loadServices = useCallback(async () => {
		const client = useClientManager.getState().client;
		const cached = cachedClient();
		if (!client || !cached) return;
		const generation = servicesGeneration.current + 1;
		servicesGeneration.current = generation;
		const isCurrent = () => generation === servicesGeneration.current;
		if (latest.current.projectContainers.length === 0) setServicesLoading(true);
		await withCleanup(
			() =>
				loadProjectServices(client, cached, environmentID, projectID, {
					isCurrent,
					setRuntimeServices,
					setProjectContainers,
					setServiceError
				}),
			() => {
				if (isCurrent()) setServicesLoading(false);
			}
		);
	}, [environmentID, projectID]);

	const reloadAll = useCallback(async () => {
		await Promise.all([
			loadProject(),
			selectedSection === 'services' ? loadServices() : undefined,
			loadProjectFiles(true)
		]);
	}, [loadProject, loadServices, loadProjectFiles, selectedSection]);

	const hasAppeared = useRef(false);
	useFocusEffect(
		useCallback(() => {
			if (hasAppeared.current) return;
			hasAppeared.current = true;
			void loadProject();
			void loadProjectFiles();
		}, [loadProject, loadProjectFiles])
	);
	const containerVersion = useResourceVersion('containers', environmentID);
	useFocusEffect(
		useCallback(() => {
			if (selectedSection !== 'services') return;
			void loadServices();
			return () => {
				servicesGeneration.current += 1;
			};
		}, [selectedSection, loadServices, containerVersion])
	);
	useOnChange(useResourceVersion('projects', environmentID), () => void reloadAll());

	const fileBrowserEntries: ManagedProjectFileEntry[] = useMemo(
		() =>
			ProjectFileWorkspaceHelpers.apply(fileBrowserFiles ?? currentProject.projectFiles ?? [], []),
		[fileBrowserFiles, currentProject.projectFiles]
	);

	const pinnedFileBrowserEntries = useMemo(
		() =>
			fileBrowserEntries.filter(
				(entry) =>
					ProjectFileWorkspaceHelpers.parentPath(entry.relativePath) === '' &&
					!entry.isDirectory &&
					composeOverrideNames.has(entry.name.toLowerCase())
			),
		[fileBrowserEntries]
	);

	const runtimeRows: RuntimeRow[] = useMemo(
		() =>
			runtimeServices.map((service) => {
				const serviceID = service.containerId;
				const container = serviceID
					? projectContainers.find((c) => containerIDMatches(c.id, serviceID))
					: undefined;
				return { id: service.name, service, container };
			}),
		[runtimeServices, projectContainers]
	);

	const environmentName = useEnvironmentName(environmentID);

	const invalidate = () => {
		const client = useClientManager.getState().client;
		const cached = cachedClient();
		if (!client || !cached) return;
		const path = (suffix: string) => client.rest.environmentPath(environmentID, suffix);
		cached.invalidate(environmentID, [
			path('projects') + '*',
			path('projects/*'),
			path('containers'),
			path('containers/*')
		]);
	};

	const markChanged = (kind: 'projects' | 'containers') =>
		useResourceMutationStore.getState().markChanged(kind, environmentID);

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const startStreamingAction = (kind: ProjectDeploymentKind, deployOptions?: DeployOptions) => {
		setErrorMessage(undefined);
		setActionStatus(undefined);
		useProjectDeploymentStore.getState().start({
			kind,
			envID: environmentID,
			targetID: projectID,
			targetName: displayName,
			environmentName,
			deployOptions,
			presentSheet: nav.openDeployment
		});
	};

	const performSimpleAction = async (suffix: string, label: string, actionID?: string) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsActioning(true);
		setRunningActionID(actionID);
		setActionStatus(`${label}…`);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					await client.rest.post<unknown>(
						client.rest.environmentPath(environmentID, `projects/${projectID}/${suffix}`)
					);
					setActionStatus('Done.');
					invalidate();
					markChanged('projects');
					showToast(Toasts.success('Action complete'));
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
					setActionStatus(undefined);
					void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
				}
			},
			() => {
				setIsActioning(false);
				setRunningActionID(undefined);
			}
		);
	};

	const runAndDismiss = async (status: string, run: () => Promise<unknown>, success: string) => {
		if (!useClientManager.getState().client) return;
		setIsActioning(true);
		setActionStatus(status);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					await run();
					invalidate();
					markChanged('projects');
					showToast(Toasts.success(success));
					dismiss();
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
					setActionStatus(undefined);
				}
			},
			() => setIsActioning(false)
		);
	};

	const deleteProject = (removeFiles: boolean) =>
		runAndDismiss(
			'Deleting…',
			() =>
				useClientManager.getState().client!.projects.destroy({
					envID: environmentID,
					projectID,
					options: { removeFiles, removeVolumes: false }
				}),
			'Project deleted'
		);

	const archiveProject = () =>
		runAndDismiss(
			'Archiving…',
			() =>
				useClientManager
					.getState()
					.client!.rest.post<unknown>(
						useClientManager
							.getState()
							.client!.rest.environmentPath(environmentID, `projects/${projectID}/archive`)
					),
			'Project archived'
		);

	const unarchiveProject = () =>
		runAndDismiss(
			'Unarchiving…',
			() =>
				useClientManager
					.getState()
					.client!.rest.post<unknown>(
						useClientManager
							.getState()
							.client!.rest.environmentPath(environmentID, `projects/${projectID}/unarchive`)
					),
			'Project unarchived'
		);

	const performServiceAction = async (action: ServiceAction, row: RuntimeRow) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		try {
			if (!(await runServiceAction(client, environmentID, projectID, action, row))) return;
			invalidate();
			markChanged('containers');
			showToast(Toasts.success('Service action complete'));
		} catch (error) {
			showToast(Toasts.error(friendlyErrorMessage(error)));
		}
	};

	const servicePermissions = {
		logs: permissionCheck(Permission.Containers.logs, environmentID),
		terminal: permissionCheck(Permission.Containers.exec, environmentID),
		stop: permissionCheck(Permission.Containers.stop, environmentID),
		start: permissionCheck(Permission.Containers.start, environmentID),
		restart: permissionCheck(Permission.Projects.restart, environmentID),
		remove: permissionCheck(Permission.Containers.delete, environmentID)
	};
	const canUpdateProject = permissionCheck(Permission.Projects.update, environmentID);
	const { items: bundleActions, supportsBackups } = useProjectBundleActions(
		environmentID,
		projectID,
		displayName
	);
	const canReadLogs = permissionCheck(Permission.Projects.logs, environmentID);
	const canSync = isV3 && permissionCheck('gitops:bidirectional', environmentID);
	const canBackUp =
		permissionCheck('gitops:backup', environmentID) && !currentProject.gitOpsManagedBy;
	const gitTitle =
		refreshedProject &&
		permissionCheck(Permission.GitOps.list, environmentID) &&
		(canSync || canBackUp)
			? projectGitBackupTitle(refreshedProject)
			: undefined;
	const workspaceSections: {
		value: WorkspaceSection;
		title: string;
		systemImage: string;
		tint: string;
	}[] = [
		{ value: 'configuration', title: 'Configuration', systemImage: 'doc.text', tint: accent },
		{
			value: 'services',
			title: 'Services',
			systemImage: 'shippingbox.fill',
			tint: systemColors.blue
		}
	];
	if (isV3 && permissionCheck(Permission.Projects.read, environmentID))
		workspaceSections.push({
			value: 'metrics',
			title: 'Metrics',
			systemImage: 'chart.xyaxis.line',
			tint: systemColors.green
		});
	if (supportsBackups || gitTitle)
		workspaceSections.push({
			value: 'backups',
			title: 'Backups',
			systemImage: 'externaldrive.badge.timemachine',
			tint: systemColors.orange
		});
	if (canReadLogs)
		workspaceSections.push({
			value: 'logs',
			title: 'Logs',
			systemImage: 'text.alignleft',
			tint: systemColors.teal
		});
	const workspaceSection = workspaceSections.some((option) => option.value === selectedSection)
		? selectedSection
		: 'configuration';

	const openDeployOptions = () =>
		nav.openDeployOptions(environmentID, {
			deploy: (options) => startStreamingAction('up', options)
		});

	const openTags = () =>
		nav.openTags(environmentID, projectID, {
			tags: (currentProject.tags ?? []).filter((tag) => tag.name !== ''),
			onChange: (tags: ProjectTag[]) => {
				setRefreshedProject((current) => ({ ...(current ?? project), tags }));
				markChanged('projects');
			}
		});

	const openTransfer = () =>
		nav.openTransfer(environmentID, projectID, {
			projectName: currentProject.name,
			sourceRunning: isRunning,
			onStarted: (activityID) => {
				markChanged('projects');
				if (activityID === '' || !hasPermission('activities:read', environmentID)) return;
				activityNav.openActivity(
					Activity.make({
						id: activityID,
						environmentID,
						sourceEnvironmentID: environmentID,
						type: '',
						status: '',
						startedAt: '',
						createdAt: ''
					})
				);
			}
		});

	const openFiles = (selection: ProjectFilesDestination) =>
		nav.openFiles(environmentID, currentProject, selection);

	const openContainer = (container: ContainerSummary) =>
		containerNav.openDetail(environmentID, container);

	const actionPrimary: ActionButtonItem = isRunning
		? {
				id: 'stop',
				title: 'Stop',
				systemImage: 'stop.fill',
				tint: systemColors.red,
				role: 'destructive',
				dismissOnConfirm: false,
				action: () => void performSimpleAction('down', 'Stopping', 'stop')
			}
		: {
				id: 'start',
				title: 'Deploy',
				systemImage: 'play.fill',
				tint: systemColors.green,
				action: () => startStreamingAction('up')
			};

	const actionSecondary: ActionButtonItem[] = [
		...(projectIsPartiallyRunning(currentProject)
			? [
					{
						id: 'start',
						title: 'Deploy',
						systemImage: 'play.fill',
						tint: systemColors.green,
						action: () => startStreamingAction('up')
					}
				]
			: []),
		...(isRunning
			? [
					{
						id: 'restart',
						title: 'Restart',
						systemImage: 'arrow.clockwise',
						tint: systemColors.orange,
						action: () => void performSimpleAction('restart', 'Restarting', 'restart')
					}
				]
			: []),
		{
			id: 'redeploy',
			title: 'Redeploy',
			systemImage: 'arrow.triangle.2.circlepath',
			tint: systemColors.purple,
			action: () => startStreamingAction('redeploy')
		},
		{
			id: 'pull',
			title: 'Pull',
			systemImage: 'arrow.down',
			tint: accent,
			action: () => startStreamingAction('pull')
		}
	];

	const actionOverflow: ActionButtonItem[] = [];
	if (supportsPost26) {
		actionOverflow.push({
			id: 'deploy-options',
			title: 'Deploy Options',
			systemImage: 'slider.horizontal.3',
			tint: systemColors.green,
			action: openDeployOptions
		});
	}
	if (hasBuild) {
		actionOverflow.push({
			id: 'build',
			title: 'Build',
			systemImage: 'hammer.fill',
			tint: systemColors.indigo,
			action: () => startStreamingAction('build')
		});
	}
	if (supportsPost26 && canUpdateProject) {
		actionOverflow.push({
			id: 'tags',
			title: 'Edit Tags',
			systemImage: 'tag',
			tint: accent,
			action: openTags
		});
	}
	if (isV3 && !transferUnsupported && hasTransferTargets) {
		actionOverflow.push({
			id: 'transfer',
			title: 'Copy or Move',
			systemImage: 'arrow.left.arrow.right',
			tint: accent,
			action: openTransfer
		});
	}
	if (currentProject.isArchived) {
		actionOverflow.push({
			id: 'unarchive',
			title: 'Unarchive Project',
			systemImage: 'tray.and.arrow.up',
			tint: accent,
			action: () => void unarchiveProject()
		});
	} else {
		actionOverflow.push({
			id: 'archive',
			title: 'Archive Project',
			systemImage: 'archivebox',
			tint: accent,
			action: () => void archiveProject()
		});
	}
	actionOverflow.push(...bundleActions);
	actionOverflow.push({
		id: 'delete',
		title: 'Delete Project',
		systemImage: 'trash',
		tint: systemColors.red,
		action: () => setShowDeleteConfirm(true)
	});

	useEffect(() => {
		if (refreshedProject) projectCache.set(environmentID, refreshedProject);
	}, [environmentID, refreshedProject]);

	return {
		environmentID,
		environmentName,
		projectID,
		currentProject,
		displayName,
		isLoading,
		isRunning,
		isActioning,
		actionStatus,
		errorMessage: errorMessage ?? (workspaceSection === 'services' ? serviceError : undefined),
		runningActionID,
		runtimeServices,
		runtimeRows,
		servicesLoading,
		workspaceSections,
		workspaceSection,
		setWorkspaceSection,
		gitTitle,
		supportsBackups,
		canReadLogs,
		composeFileName: projectComposeFileName(currentProject),
		fileBrowserFiles,
		fileBrowserLoading,
		fileBrowserErrorMessage,
		pinnedFileBrowserEntries,
		reloadFiles: () => void loadProjectFiles(true),
		refresh: reloadAll,
		toolbar: { primary: actionPrimary, secondary: actionSecondary, overflow: actionOverflow },
		showDeleteConfirm,
		setShowDeleteConfirm,
		deleteProject: (removeFiles: boolean) => void deleteProject(removeFiles),
		performServiceAction: (action: ServiceAction, row: RuntimeRow) =>
			void performServiceAction(action, row),
		servicePermissions,
		openFiles,
		openContainer,
		openServiceLogs: (container: ContainerSummary) =>
			containerNav.openLogs(environmentID, container.id, containerDisplayName(container)),
		openServiceTerminal: (container: ContainerSummary) =>
			containerNav.openTerminal(environmentID, container.id, containerDisplayName(container)),
		openLogsFullScreen: (token: string) =>
			nav.openLogs(environmentID, projectID, displayName, token)
	};
}

export type ProjectDetailModel = ReturnType<typeof useProjectDetail>;
