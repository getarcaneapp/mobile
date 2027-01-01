import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTabStackGroup } from '@/features/navigation/tab-stack-group';
import { AppState, Platform } from 'react-native';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';

import '@/stores/environment-detail-streams';

import { AppTabIDs, type AppTab } from '@/core/app-tab';
import { hasPermission } from '@/core/auth/permissions';
import { canonicalServerOrigin } from '@/core/networking/server-identity';
import { storage } from '@/core/storage';
import { nextInstanceKey } from '@/core/with-cleanup';
import { Permission } from '@/sdk/models/role/Permission';
import { User } from '@/sdk/models/user/User';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { useActivityHistoryMutationStore } from '@/stores/activity-history-mutation-store';
import { useOnChange } from '@/features/containers/hooks';
import { useClientManager } from '@/stores/client-manager';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { useDashboardOverviewStore } from '@/stores/dashboard-overview-store';
import { useDashboardStreamStore } from '@/stores/dashboard-stream-store';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { resolveTabs, useNavTabsStore } from '@/stores/nav-tabs-store';
import { usePinnedItemsStore } from '@/stores/pinned-items-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import { useMaxStatsStreams } from '@/stores/system-stats-history-store';

import { presentDeleteConfirmation } from '@/ui/components/delete-confirmation';
import {
	recordRecentEnvironment,
	type PickerEnvironment
} from '@/ui/components/environment-context.types';

import type { ResourceReference } from './components/all-environments-dashboard.types';
import type { WidgetResourceKind } from './custom-widgets';
import {
	arcaneUpgradeConfirmation,
	countAvailabilityIssues,
	dashboardWarningMessage,
	displayName,
	liveStatsLimitMessage,
	needsAttentionItems,
	overviewCounts,
	reappearRefreshIntervalMs,
	resolveImageUpdateCount,
	type AttentionAction,
	type DashboardTotalsTile,
	type NeedsAttentionItem
} from './dashboard-logic';
import type { OverviewAttentionAction } from './dashboard-overview-logic';
import { createDashboardViewStore } from './dashboard-view-store';

const recentEnvironmentsKey = 'arcane.recentEnvironmentsByServer';
const emptyRecentEnvironments: readonly string[] = [];
let cachedRecentRaw: string | undefined;
let cachedRecentMap: Record<string, string[]> = {};

function readRecentEnvironmentsMap(): Record<string, string[]> {
	const raw = storage.string(recentEnvironmentsKey);
	if (raw === cachedRecentRaw) return cachedRecentMap;
	cachedRecentRaw = raw;
	if (!raw) {
		cachedRecentMap = {};
		return cachedRecentMap;
	}
	try {
		const parsed = JSON.parse(raw) as unknown;
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
			cachedRecentMap = {};
			return cachedRecentMap;
		}
		const map: Record<string, string[]> = {};
		for (const [origin, value] of Object.entries(parsed)) {
			if (Array.isArray(value)) {
				map[origin] = value.filter((id): id is string => typeof id === 'string');
			}
		}
		cachedRecentMap = map;
	} catch {
		cachedRecentMap = {};
	}
	return cachedRecentMap;
}

function subscribeRecentEnvironments(listener: () => void) {
	return storage.subscribe(recentEnvironmentsKey, listener);
}

function createViewState() {
	let unmounted = false;
	return {
		store: createDashboardViewStore(() => unmounted),
		setUnmounted: (value: boolean) => {
			unmounted = value;
		}
	};
}

export function useDashboardModel() {
	const router = useRouter();
	const navigation = useNavigation();
	const group = useTabStackGroup('(dashboard)');

	const [{ store, setUnmounted }] = useState(createViewState);
	const view = useStore(
		store,
		useShallow((s) => ({
			allEnvironments: s.allEnvironments,
			environments: s.environments,
			volumesTotal: s.volumesTotal,
			volumeCounts: s.volumeCounts,
			supplementalImageUpdatesTotal: s.supplementalImageUpdatesTotal,
			liveCounts: s.liveCounts,
			environmentLiveStates: s.environmentLiveStates,
			volumeCountUnavailableEnvironmentIDs: s.volumeCountUnavailableEnvironmentIDs,
			updateCountUnavailableEnvironmentIDs: s.updateCountUnavailableEnvironmentIDs,
			hasLoadedEnvironmentCounts: s.hasLoadedEnvironmentCounts,
			failedActivities: s.failedActivities,
			rawEnvironmentCount: s.rawEnvironmentCount,
			isLoading: s.isLoading,
			hasLoadedOnce: s.hasLoadedOnce,
			hasLoadedEnvironments: s.hasLoadedEnvironments,
			cardRefreshToken: s.cardRefreshToken,
			lastSuccessfulRefreshAt: s.lastSuccessfulRefreshAt
		}))
	);

	const client = useClientManager((s) => s.client);
	const parsedServerURL = useClientManager((s) => s.parsedServerURL);
	const currentUser = useClientManager((s) => s.currentUser);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const allEnvironmentsPreview = useClientManager((s) => s.allEnvironmentsPreview);
	const refreshedDashboardPreview = useClientManager((s) => s.refreshedDashboardPreview);
	useClientManager((s) => s.accessGeneration);

	const serverOrigin = parsedServerURL ? canonicalServerOrigin(parsedServerURL) : undefined;
	const recentEnvironmentsMap = useSyncExternalStore(
		subscribeRecentEnvironments,
		readRecentEnvironmentsMap
	);
	const recentEnvironmentIDs =
		(serverOrigin ? recentEnvironmentsMap[serverOrigin] : undefined) ?? emptyRecentEnvironments;

	const catalogRevision = useEnvironmentsStore((s) => s.environmentCatalogRevision);
	const dockerRevision = useEnvironmentsStore((s) => s.dockerInformationRevision);
	const dockerInfoByEnvironmentID = useEnvironmentsStore((s) => s.dockerInfoByEnvironmentID);

	const aggregate = useDashboardStreamStore((s) => s.aggregate);
	const attention = useDashboardStreamStore((s) => s.attention);
	const streamFailed = useDashboardStreamStore((s) => s.streamFailed);
	const streamUnsupported = useDashboardStreamStore((s) => s.streamUnsupported);
	const streamOffline = useDashboardStreamStore((s) => s.offline);
	const latestClear = useActivityHistoryMutationStore((s) => s.latestClear);
	const mutationVersions = useResourceMutationStore((s) => s.versions);
	usePinnedItemsStore((s) => s.version);

	const [consumerID] = useState(() => nextInstanceKey('dashboard'));
	const holdsStreamsRef = useRef(false);
	const isVisibleRef = useRef(false);
	const wasBackgroundedRef = useRef(false);

	const [showAttentionSummary, setShowAttentionSummary] = useState(false);
	const [showAttentionCenter, setShowAttentionCenter] = useState(false);
	const pendingAttentionAction = useRef<(() => void) | undefined>(undefined);
	const [showPruneSheet, setShowPruneSheet] = useState(false);
	const [showEnvironmentPicker, setShowEnvironmentPicker] = useState(false);
	const [showCountAvailability, setShowCountAvailability] = useState(false);

	const acquireStreams = useCallback(() => {
		holdsStreamsRef.current = true;
		useEnvironmentsStore.getState().setVisible(true, consumerID);
	}, [consumerID]);

	const releaseStreams = useCallback(() => {
		if (!holdsStreamsRef.current) return;
		holdsStreamsRef.current = false;
		useEnvironmentsStore.getState().setVisible(false, consumerID);
	}, [consumerID]);

	useEffect(() => {
		setUnmounted(false);
		return () => {
			setUnmounted(true);
			if (holdsStreamsRef.current) {
				holdsStreamsRef.current = false;
				useEnvironmentsStore.getState().setVisible(false, consumerID);
			}
		};
	}, [consumerID, setUnmounted]);

	useEffect(() => {
		useEnvironmentsStore.getState().configure(client);
	}, [client]);

	useOnChange(client, () => {
		if (!client || !store.getState().hasLoadedOnce) return;
		if (isVisibleRef.current) void store.getState().refreshDashboard(false);
		else store.setState({ needsRefreshOnAppear: true });
	});

	useFocusEffect(
		useCallback(() => {
			isVisibleRef.current = true;
			if (AppState.currentState !== 'background') acquireStreams();
			const state = store.getState();
			if (!state.hasLoadedOnce) {
				void state.loadData();
			} else if (
				state.needsRefreshOnAppear ||
				state.lastRefreshAt === undefined ||
				Date.now() - state.lastRefreshAt > reappearRefreshIntervalMs
			) {
				void state.refreshDashboard(false);
			}
			return () => {
				isVisibleRef.current = false;
			};
		}, [acquireStreams, store])
	);

	useEffect(() => {
		const tabStack = navigation.getParent();
		if (!tabStack) return;
		const unsubscribe = tabStack.addListener('blur', () => releaseStreams());
		const focus = tabStack.addListener('focus', () => {
			if (isVisibleRef.current && AppState.currentState !== 'background') acquireStreams();
		});
		const stateListener = navigation.addListener('blur', () => {
			if (!tabStack.isFocused()) releaseStreams();
		});
		return () => {
			unsubscribe();
			focus();
			stateListener();
		};
	}, [navigation, acquireStreams, releaseStreams]);

	useEffect(() => {
		const subscription = AppState.addEventListener('change', (phase) => {
			if (phase === 'background') {
				const resumes = holdsStreamsRef.current;
				releaseStreams();
				wasBackgroundedRef.current = resumes || isVisibleRef.current;
			} else if (phase === 'active') {
				if (!wasBackgroundedRef.current) return;
				wasBackgroundedRef.current = false;
				if (!isVisibleRef.current) {
					store.setState({ needsRefreshOnAppear: true });
					return;
				}
				acquireStreams();
				if (store.getState().hasLoadedOnce) void store.getState().refreshDashboard(false);
				else store.setState({ needsRefreshOnAppear: true });
			}
		});
		return () => subscription.remove();
	}, [acquireStreams, releaseStreams, store]);

	useEffect(() => {
		if (!serverOrigin || allEnvironmentsPreview) return;
		const map = readRecentEnvironmentsMap();
		const current = map[serverOrigin] ?? [];
		if (current[0] === activeEnvironmentID) return;
		storage.setJSON(recentEnvironmentsKey, {
			...map,
			[serverOrigin]: recordRecentEnvironment(current, activeEnvironmentID)
		});
	}, [serverOrigin, activeEnvironmentID, allEnvironmentsPreview]);

	const firstActive = useRef(true);
	useEffect(() => {
		if (firstActive.current) {
			firstActive.current = false;
			return;
		}
		store.getState().reorderForActiveEnvironment();
	}, [activeEnvironmentID, store]);

	useEffect(() => {
		store.getState().updateEnvironmentCatalogFromStore();
	}, [catalogRevision, store]);

	useEffect(() => {
		store.getState().updateLiveStateFromStore();
	}, [dockerRevision, store]);

	const previousAggregate = useRef(aggregate);
	useEffect(() => {
		const previous = previousAggregate.current;
		previousAggregate.current = aggregate;
		if (!previous || !aggregate || previous === aggregate) return;
		const containersChanged =
			previous.runningContainers !== aggregate.runningContainers ||
			previous.stoppedContainers !== aggregate.stoppedContainers ||
			previous.totalContainers !== aggregate.totalContainers ||
			previous.totalImages !== aggregate.totalImages;
		if (containersChanged) void store.getState().refreshLiveCounts();
	}, [aggregate, store]);

	useEffect(() => {
		if (latestClear) store.getState().applyHistoryClear();
	}, [latestClear, store]);

	const firstMutation = useRef(true);
	useEffect(() => {
		if (firstMutation.current) {
			firstMutation.current = false;
			return;
		}
		if (!store.getState().hasLoadedOnce) return;
		if (!isVisibleRef.current) {
			store.setState({ needsRefreshOnAppear: true });
			return;
		}
		const timer = setTimeout(() => void store.getState().refreshDashboard(false), 800);
		return () => clearTimeout(timer);
	}, [mutationVersions, store]);

	const enabledEnvironments = useMemo(
		() => view.allEnvironments.filter((e) => e.enabled),
		[view.allEnvironments]
	);
	const sharedImageUpdatesTotal = useImageUpdateCountStore((s) =>
		s.total(
			client,
			currentUser?.id,
			enabledEnvironments.map((e) => e.id)
		)
	);
	const imageUpdatesTotal = resolveImageUpdateCount(
		sharedImageUpdatesTotal,
		aggregate?.imageUpdates,
		view.supplementalImageUpdatesTotal
	);
	const isAdmin = currentUser ? User.isAdmin(currentUser) : false;
	const canPrune = useClientManager(() =>
		allEnvironmentsPreview
			? enabledEnvironments.some((e) => hasPermission(Permission.System.prune, e.id))
			: hasPermission(Permission.System.prune, activeEnvironmentID)
	);

	const hasPinnedDashboardResources = usePinnedItemsStore(
		(s) =>
			s.pinnedIDs('container', activeEnvironmentID).size > 0 ||
			s.pinnedIDs('project', activeEnvironmentID).size > 0
	);

	const showsSkeleton = !view.hasLoadedOnce && view.isLoading;
	const showsEmptyState =
		!showsSkeleton && view.environments.length === 0 && view.hasLoadedEnvironments;

	const unhealthyContainers = useDashboardStreamStore((s) =>
		enabledEnvironments.reduce((total, e) => {
			if (
				(!allEnvironmentsPreview && e.id !== activeEnvironmentID) ||
				!environmentIsOnline(e) ||
				s.attention.erroringEnvironmentIDs.has(e.id)
			)
				return total;
			return (
				total +
				(s.statesByEnvironmentID[e.id]?.snapshot?.containers.counts.unhealthyContainers ?? 0)
			);
		}, 0)
	);
	const attentionItems = needsAttentionItems({
		attention,
		unhealthyContainers,
		allEnvironments: view.allEnvironments,
		allEnvironmentsPreview,
		imageUpdatesTotal,
		failedActivityCount: view.failedActivities.length
	});

	const countIssues = countAvailabilityIssues({
		hasLoadedEnvironmentCounts: view.hasLoadedEnvironmentCounts,
		allEnvironments: view.allEnvironments,
		liveStates: view.environmentLiveStates,
		liveCounts: view.liveCounts,
		volumeCountUnavailableEnvironmentIDs: view.volumeCountUnavailableEnvironmentIDs,
		updateCountUnavailableEnvironmentIDs: view.updateCountUnavailableEnvironmentIDs,
		hasStreamAggregate: aggregate !== undefined
	});

	const maxStreams = useMaxStatsStreams();
	const liveStatsMessage = liveStatsLimitMessage(enabledEnvironments.length, maxStreams);
	const catalogFailed = useEnvironmentsStore((s) => !s.hasLoaded && !!s.errorMessage);
	const overviewFailed = useDashboardOverviewStore(
		(s) =>
			refreshedDashboardPreview &&
			[
				s.events.status,
				s.jobs.status,
				s.activities.status,
				s.risk.status,
				s.diskUsage.status
			].includes('failed')
	);
	const dashboardWarning = dashboardWarningMessage({
		catalogFailed,
		streamFailed,
		streamUnsupported,
		streamOffline,
		overviewFailed,
		hasOnlineEnvironment: enabledEnvironments.some(environmentIsOnline)
	});

	const pinned = useNavTabsStore((s) => s.pinnedTabs);
	const canAccess = useClientManager((s) => s.canAccess);
	const accessGeneration = useClientManager((s) => s.accessGeneration);
	const visibleTabs = useMemo(() => {
		void accessGeneration;
		return new Set<AppTab>(resolveTabs(pinned, new Set(AppTabIDs.filter(canAccess))));
	}, [pinned, canAccess, accessGeneration]);

	const selectTab = (tab: AppTab, params?: Record<string, string>) => {
		if (visibleTabs.has(tab))
			router.navigate({ pathname: `/(tabs)/(${tab})/${tab}` as never, params });
		else router.push({ pathname: `/(tabs)/${group}/${tab}` as never, params });
	};

	const push = (path: string, params?: Record<string, string>) =>
		router.push({ pathname: `/(tabs)/${group}/${path}` as never, params });

	const openEnvironment = (environment: Pick<Environment, 'id' | 'name'>) =>
		push('environment/[id]', { id: environment.id, name: environment.name ?? environment.id });
	const openContainer = (container: ContainerSummary, environmentID: string) =>
		push('container/[id]', { id: container.id, envID: environmentID });
	const openProject = (project: ProjectDetails) =>
		push('project/[id]', { id: project.id, envID: activeEnvironmentID, name: project.name });
	const openVulnerabilities = (environmentID: string) =>
		push('imageVulnerabilities', { envID: environmentID });
	const openVolumes = () => push('volumes');
	const openImageUpdates = () => push('image-updates-sheet');
	const openActivityCenter = () => push('activity-center');
	const openSearch = () => push('search');
	const openAPIKeys = () => push('apiKeys');
	const openUpdateAll = () => push('update-all-environments');

	const openTile = (tile: DashboardTotalsTile) => {
		switch (tile) {
			case 'running':
				return selectTab('containers', { state: 'Running', request: String(Date.now()) });
			case 'stopped':
				return selectTab('containers', { state: 'Stopped', request: String(Date.now()) });
			case 'images':
				return selectTab('images');
			case 'volumes':
				return openVolumes();
			case 'updates':
				return openImageUpdates();
			case 'vulnerabilities':
				return openVulnerabilities(attention.mostVulnerableEnvironmentID ?? activeEnvironmentID);
			case 'hostsOnline':
			case 'cpuCores':
			case 'memory':
				return;
		}
	};

	const runAttentionAction = (action: AttentionAction) => {
		switch (action.kind) {
			case 'environment':
				return openEnvironment({ id: action.id, name: action.name });
			case 'vulnerabilities':
				return openVulnerabilities(action.id);
			case 'unhealthyContainers':
				return selectTab('containers', { state: 'Unhealthy', request: String(Date.now()) });
			case 'imageUpdates':
				return openImageUpdates();
			case 'apiKeys':
				return openAPIKeys();
			case 'failedActivities':
				return push('activity-center', { status: 'failed' });
		}
	};

	const environmentNamed = (environmentID: string) => {
		const environment = view.allEnvironments.find((e) => e.id === environmentID);
		return { id: environmentID, name: environment?.name ?? environmentID };
	};

	const runOverviewAction = (action: OverviewAttentionAction) => {
		switch (action.kind) {
			case 'environment':
				return openEnvironment(environmentNamed(action.environmentID));
			case 'containers':
				if (!allEnvironmentsPreview && activeEnvironmentID !== action.environmentID) {
					useClientManager
						.getState()
						.setActiveEnvironment(
							action.environmentID,
							environmentNamed(action.environmentID).name
						);
				}
				return runAttentionAction({ kind: 'unhealthyContainers' });
			case 'imageUpdates':
				return openImageUpdates();
			case 'containerLogs':
				return push('container/[id]', { id: action.containerID, envID: action.environmentID });
			case 'vulnerabilities':
				return openVulnerabilities(action.environmentID);
			case 'jobs':
				return openJobs(action.environmentID);
			case 'failedActivities':
				return push('activity-center', { status: 'failed' });
			case 'apiKeys':
				return openAPIKeys();
			case 'upgrade':
				return push('system-upgrade', { envID: action.environmentID });
		}
	};

	const openJobs = (environmentID: string) => push('jobs-list', { envID: environmentID });

	const performAttention = (item: NeedsAttentionItem) => {
		setShowAttentionSummary(false);
		const action = () => runAttentionAction(item.action);
		if (showAttentionCenter) {
			setShowAttentionCenter(false);
			if (Platform.OS === 'android') action();
			else pendingAttentionAction.current = action;
		} else if (item.presentsSheet) {
			setTimeout(action, 250);
		} else {
			action();
		}
	};

	const openAttentionCenter = () => {
		setShowAttentionSummary(false);
		setTimeout(() => setShowAttentionCenter(true), 250);
	};

	const attentionCenterDismissed = () => {
		setShowAttentionCenter(false);
		const action = pendingAttentionAction.current;
		pendingAttentionAction.current = undefined;
		action?.();
	};

	const arcaneUpgradeCount = attention.arcaneUpgradeCount ?? 0;
	const showsArcaneUpgradeBanner = isAdmin && arcaneUpgradeCount > 0;
	const pressUpdateAll = () => {
		presentDeleteConfirmation({
			title: 'Update All Agents?',
			message: arcaneUpgradeConfirmation(attention.arcaneUpgrades),
			icon: 'arrow.up.circle',
			actions: [{ title: 'Update All', action: openUpdateAll }],
			dismissOnConfirm: false
		});
	};

	const activeEnvironmentName = useClientManager((s) => s.activeEnvironmentName);
	const pickerEnvironments: PickerEnvironment[] = view.allEnvironments.map((e) => ({
		id: e.id,
		displayName: displayName(e),
		apiUrl: e.apiUrl,
		status: e.status,
		enabled: e.enabled
	}));
	const selectEnvironment = (environment: PickerEnvironment) => {
		setShowEnvironmentPicker(false);
		useClientManager.getState().setActiveEnvironment(environment.id, environment.displayName);
	};

	return {
		store,
		activeEnvironmentName,
		pickerEnvironments,
		recentEnvironmentIDs,
		selectEnvironment,
		view,
		client,
		currentUser,
		activeEnvironmentID,
		allEnvironmentsPreview,
		refreshedDashboardPreview,
		isAdmin,
		canPrune,
		enabledEnvironments,
		dockerInfoByEnvironmentID,
		imageUpdatesTotal,
		attention,
		attentionItems,
		countIssues,
		liveStatsMessage,
		dashboardWarning,
		lastRefreshAt: view.lastSuccessfulRefreshAt,
		showsSkeleton,
		showsEmptyState,
		hasPinnedDashboardResources,
		arcaneUpgradeCount,
		arcaneUpgradeVersion: attention.arcaneUpgradeVersion,
		showsArcaneUpgradeBanner,
		pressUpdateAll,

		showAttentionSummary,
		setShowAttentionSummary,
		showAttentionCenter,
		setShowAttentionCenter,
		openAttentionCenter,
		attentionCenterDismissed,
		performAttention,
		showPruneSheet,
		setShowPruneSheet,
		showEnvironmentPicker,
		setShowEnvironmentPicker,
		showCountAvailability,
		setShowCountAvailability,

		refresh: () => store.getState().refreshDashboard(),
		showNextEnvironmentBatch: () => store.getState().showNextEnvironmentBatch(),
		refreshEnvironmentDockerInfo: (id: string) => store.getState().refreshEnvironmentDockerInfo(id),

		overviewCounts: overviewCounts(aggregate, view.liveCounts),
		selectTab,
		openEnvironment,
		openContainer,
		openProject,
		openTile,
		openActivityCenter,
		canSearch: canAccess('search'),
		openSearch,
		openActivity: (status?: 'failed') => push('activity-center', status ? { status } : undefined),
		openImageUpdates,
		openSecurity: () =>
			openVulnerabilities(attention.mostVulnerableEnvironmentID ?? activeEnvironmentID),
		openJobs,
		runOverviewAction,
		openResourceTab: (kind: WidgetResourceKind, state?: string) =>
			selectTab(kind, state ? { state, request: String(Date.now()) } : undefined),
		openResource: ({ kind, resourceID, environmentID, name }: ResourceReference) => {
			const params = { envID: environmentID };
			switch (kind) {
				case 'containers':
					return push('container/[id]', { ...params, id: resourceID });
				case 'projects':
					return push('project/[id]', { ...params, id: resourceID, name });
				case 'images':
					return push('image/[id]', { ...params, id: resourceID });
				case 'volumes':
					return push('volume/[name]', { ...params, name: resourceID });
				case 'networks':
					return push('network/[id]', { ...params, id: resourceID });
			}
		},
		openContainerLogs: (environmentID: string, containerID: string, title: string) =>
			push('container/[id]/logs', { id: containerID, envID: environmentID, title }),
		openDashboardLayout: () => push('settings/app/dashboard-widgets'),
		openSystemUpgrade: (environmentID: string) => push('system-upgrade', { envID: environmentID }),
		openPrune: (environmentID?: string) =>
			router.push({
				pathname: `/(tabs)/${group}/system-prune` as never,
				params: environmentID
					? { envID: environmentID }
					: allEnvironmentsPreview
						? { all: '1', envID: activeEnvironmentID }
						: { envID: activeEnvironmentID }
			}),
		openEnvironmentColor: (environment: Environment) =>
			push('environment-color', { id: environment.id, name: environment.name ?? environment.id })
	};
}

export type DashboardModel = ReturnType<typeof useDashboardModel>;
