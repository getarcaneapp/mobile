import { useEffect, useState, useSyncExternalStore } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import { trimSlashes } from '@/core/text';
import { withCleanup } from '@/core/with-cleanup';
import { lightHaptic, performListAction } from '@/features/containers/container-actions';
import { themedIconUrl } from '@/features/containers/container-model';
import {
	statsAxisLabel,
	statsWindowMs,
	StatsText
} from '@/features/containers/container-stats-frame';
import { useIsScreenFocused } from '@/features/containers/hooks';
import { useContainerStats } from '@/features/containers/use-container-stats';
import {
	containerLogStore,
	useLogStore,
	usePausesLogsInBackground
} from '@/features/containers/use-log-viewer';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { Permission } from '@/sdk/models/role/Permission';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { useClientManager } from '@/stores/client-manager';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { useDashboardOverviewStore } from '@/stores/dashboard-overview-store';
import { useDashboardStreamStore } from '@/stores/dashboard-stream-store';
import { useResourceVersion, useResourceVersionIn } from '@/stores/resource-mutation-store';
import { useStatsSeries } from '@/stores/system-stats-history-store';
import { systemColors } from '@/theme/colors';
import { badgePresentation } from '@/ui/components/resource-status';

import {
	queryFilterText,
	widgetResourceKinds,
	type CustomWidget,
	type WidgetResourceKind
} from './custom-widgets';
import { loadingGlance, messageGlance, percentDomain, type GlanceWidget } from './dashboard-glance';
import { projectIsRunning } from './dashboard-logic';
import {
	loadResourceQuery,
	type ResourceQueryInput,
	type ResourceQueryResult
} from './resource-query';
import type { AllEnvironmentsDashboardModel } from './use-all-environments-dashboard';
import { runProjectAction } from './use-dashboard-pinned';
import { environmentGauges, ringGauges, ringValueText } from './use-environment-row';

type Model = AllEnvironmentsDashboardModel;
type Loaded<Value> = { key: string; value?: Value; error?: string };

function useLoaded<Value>(
	key: string | undefined,
	refreshKey: string,
	load: (client: ArcaneClient, key: string) => Promise<Value>
): Omit<Loaded<Value>, 'key'> {
	const client = useClientManager((s) => s.client);
	const [loaded, setLoaded] = useState<Loaded<Value>>();
	useEffect(() => {
		if (!client || key === undefined) return;
		const controller = new AbortController();
		load(client.withSignal(controller.signal), key)
			.then((value) => {
				if (!controller.signal.aborted) setLoaded({ key, value });
			})
			.catch((error: unknown) => {
				if (controller.signal.aborted || isCancellation(error)) return;
				setLoaded((current) =>
					current?.key === key && current.value !== undefined
						? current
						: { key, error: friendlyErrorMessage(error) }
				);
			});
		return () => controller.abort();
	}, [client, key, refreshKey, load]);
	return loaded !== undefined && loaded.key === key ? loaded : {};
}

const loadQuery = (client: ArcaneClient, key: string): Promise<ResourceQueryResult> =>
	loadResourceQuery(client, JSON.parse(key) as ResourceQueryInput);

export function useResourceQuery(widget: CustomWidget, model: Model) {
	const can = usePermissionCheck();
	const { config } = widget;
	const kind = config.resourceKind;
	const picked = config.environmentIds ?? [];
	const targets = kind
		? model.environments.filter(
				(environment) =>
					environmentIsOnline(environment) &&
					(picked.length === 0 || picked.includes(environment.id)) &&
					can(widgetResourceKinds[kind].permission, environment.id)
			)
		: [];
	const version = useResourceVersionIn(kind ?? 'containers', targets);
	const loadedAt = useDashboardOverviewStore((s) => s.loadedAt);
	const liveCounts = useDashboardStreamStore((s) =>
		targets
			.map(({ id }) => {
				const snapshot = s.statesByEnvironmentID[id]?.snapshot;
				if (!snapshot) return '';
				return kind === 'images'
					? snapshot.imageUsageCounts.totalImages
					: Object.values(snapshot.containers.counts).join('/');
			})
			.join(',')
	);
	const input: ResourceQueryInput = { config, environmentIDs: targets.map(({ id }) => id) };
	const { value, error } = useLoaded(
		targets.length > 0 ? JSON.stringify(input) : undefined,
		`${version}|${loadedAt}|${liveCounts}`,
		loadQuery
	);
	const message = !kind ? 'Not configured' : targets.length === 0 ? 'Agents unavailable' : error;
	return {
		kind,
		total: value === undefined ? undefined : formatCount(value.total),
		rows: value?.rows ?? [],
		filterText: queryFilterText(config),
		agentText: pluralCount(targets.length, 'agent'),
		showsAgents: model.environments.length > 1,
		isLoading: message === undefined && value === undefined,
		message: message ?? (value?.rows.length === 0 ? 'No matches' : undefined)
	};
}

export type WidgetTarget =
	| { status: 'ready'; environment: Environment; resourceID: string }
	| { status: 'unavailable'; message: string };

export function useWidgetTarget(widget: CustomWidget, model: Model): WidgetTarget {
	const can = usePermissionCheck();
	const { environmentIds, resourceId, resourceKind } = widget.config;
	const unavailable = (message: string): WidgetTarget => ({ status: 'unavailable', message });
	const environmentID = environmentIds?.[0];
	if (environmentID === undefined || (widget.type !== 'environment' && !resourceId))
		return unavailable('Not configured');
	const environment = model.environments.find((entry) => entry.id === environmentID);
	if (!environment) return unavailable('Agent unavailable');
	const permissions =
		widget.type === 'environment'
			? []
			: [
					resourceKind === 'projects' ? Permission.Projects.read : Permission.Containers.read,
					...(widget.type === 'containerLogs' ? [Permission.Containers.logs] : [])
				];
	if (!permissions.every((permission) => can(permission, environmentID)))
		return unavailable('No access');
	if (widget.type !== 'environment' && !environmentIsOnline(environment))
		return unavailable('Agent offline');
	return { status: 'ready', environment, resourceID: resourceId ?? '' };
}

type ResourceDetail = {
	name: string;
	status: string;
	isRunning: boolean;
	icon: { iconLightUrl?: string; iconDarkUrl?: string; labels?: Record<string, string> };
};

async function loadDetail(client: ArcaneClient, key: string): Promise<ResourceDetail> {
	const [kind, envID = '', id = ''] = JSON.parse(key) as string[];
	if (kind === 'projects') {
		const project = await client.projects.get({ envID, projectID: id });
		return {
			name: project.name,
			status: project.status,
			isRunning: projectIsRunning(project),
			icon: { iconLightUrl: project.iconLightUrl, iconDarkUrl: project.iconDarkUrl }
		};
	}
	const container = await client.containers.inspect({ envID, id });
	return {
		name: trimSlashes(container.name) || id.slice(0, 12),
		status: container.state.status,
		isRunning: container.state.running,
		icon: {
			iconLightUrl: container.iconLightUrl,
			iconDarkUrl: container.iconDarkUrl,
			labels: container.labels
		}
	};
}

export type WidgetResourceTarget = {
	kind: Extract<WidgetResourceKind, 'containers' | 'projects'>;
	environmentID: string;
	resourceID: string;
};

function useResourceDetail({ kind, environmentID, resourceID }: WidgetResourceTarget) {
	const version = useResourceVersion(kind, environmentID);
	const loadedAt = useDashboardOverviewStore((s) => s.loadedAt);
	const liveCounts = useDashboardStreamStore((s) =>
		Object.values(s.statesByEnvironmentID[environmentID]?.snapshot?.containers.counts ?? {}).join(
			'/'
		)
	);
	return useLoaded(
		JSON.stringify([kind, environmentID, resourceID]),
		`${version}|${loadedAt}|${liveCounts}`,
		loadDetail
	);
}

export type WidgetResourceAction = 'start' | 'stop' | 'restart';

const actionPresentation = {
	start: { title: 'Start', systemImage: 'play.fill' },
	stop: { title: 'Stop', systemImage: 'stop.fill' },
	restart: { title: 'Restart', systemImage: 'arrow.clockwise' }
} as const;

export function useResourceWidget(target: WidgetResourceTarget, isDark: boolean) {
	const { kind, environmentID, resourceID } = target;
	const can = usePermissionCheck();
	const { value: detail, error } = useResourceDetail(target);
	const [running, setRunning] = useState<WidgetResourceAction>();
	const permissions = {
		start: kind === 'projects' ? Permission.Projects.deploy : Permission.Containers.start,
		stop: kind === 'projects' ? Permission.Projects.down : Permission.Containers.stop,
		restart: kind === 'projects' ? Permission.Projects.restart : Permission.Containers.restart
	};
	const choices: WidgetResourceAction[] = detail?.isRunning ? ['restart', 'stop'] : ['start'];
	const run = async (action: WidgetResourceAction) => {
		if (running !== undefined) return;
		lightHaptic();
		setRunning(action);
		await withCleanup(
			() =>
				kind === 'projects'
					? runProjectAction(environmentID, resourceID, action)
					: performListAction(action, environmentID, resourceID),
			() => setRunning(undefined)
		);
	};
	const badge = detail ? badgePresentation({ status: detail.status }) : undefined;
	return {
		detail,
		error,
		status: badge?.displayText,
		statusTint: badge?.tint,
		iconURL: detail ? themedIconUrl(detail.icon, isDark) : undefined,
		runningAction: running,
		actions: detail
			? choices
					.filter((action) => can(permissions[action], environmentID))
					.map((action) => ({
						id: action,
						...actionPresentation[action],
						run: () => void run(action)
					}))
			: []
	};
}

export function useContainerStatsGlance(target: WidgetResourceTarget): {
	name: string | undefined;
	glance: GlanceWidget;
} {
	const { environmentID, resourceID } = target;
	const { value: detail, error } = useResourceDetail(target);
	const { latest, series, errorMessage } = useContainerStats(environmentID, resourceID);
	if (error) return { name: undefined, glance: messageGlance(error) };
	if (detail && !detail.isRunning)
		return { name: detail.name, glance: messageGlance('Not running') };
	if (!latest)
		return {
			name: detail?.name,
			glance: errorMessage ? messageGlance(errorMessage) : loadingGlance
		};
	const lines = [{ id: 'cpu', tint: systemColors.blue, points: series.cpu }] as const;
	const legend = (
		id: string,
		label: string,
		text: string,
		tint: 'purple' | 'green' | 'orange' | 'blue'
	) => ({ id, label, value: 1, text, tint });
	return {
		name: detail?.name,
		glance: {
			value: { amount: `${latest.cpuPercent.toFixed(1)}%` },
			caption: 'CPU',
			chart:
				lines[0].points.length > 1
					? {
							lines,
							domain: percentDomain(lines),
							formatTick: (value, step) => statsAxisLabel(value, step, 'percent'),
							liveWindowMs: statsWindowMs,
							label: 'Container CPU usage over time'
						}
					: undefined,
			legend: [
				legend('memory', 'Memory', StatsText.memory(latest.memoryUsed), 'purple'),
				legend('received', 'Received', StatsText.rate(latest.netRxPerSec), 'green'),
				legend('read', 'Disk Read', StatsText.rate(latest.blockReadPerSec), 'blue'),
				legend('sent', 'Sent', StatsText.rate(latest.netTxPerSec), 'orange')
			]
		}
	};
}

export const widgetLogLines = 8;

export function useContainerLogTail(target: WidgetResourceTarget) {
	const { environmentID, resourceID } = target;
	const { value: detail } = useResourceDetail(target);
	const store = useLogStore(() => containerLogStore(environmentID, resourceID));
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
	const isFocused = useIsScreenFocused();
	usePausesLogsInBackground(store);
	useEffect(() => {
		if (!isFocused) return;
		store.start();
		return () => store.stop();
	}, [store, isFocused]);
	const { connectionState, lines } = snapshot;
	return {
		name: detail?.name ?? 'Container Logs',
		lines: lines.slice(-widgetLogLines),
		isLoading:
			lines.length === 0 &&
			(connectionState.kind === 'connecting' || connectionState.kind === 'idle'),
		message:
			lines.length > 0
				? undefined
				: connectionState.kind === 'failed'
					? connectionState.message
					: 'No log output'
	};
}

export function useAgentGlance(environment: Environment): GlanceWidget {
	const stats = useStatsSeries(environment.id)?.latest;
	const counts = useDashboardStreamStore(
		(s) => s.statesByEnvironmentID[environment.id]?.snapshot?.containers.counts
	);
	const hasFailed = useDashboardStreamStore(
		(s) => s.statesByEnvironmentID[environment.id]?.streamError === true
	);
	if (!environmentIsOnline(environment)) return messageGlance('Offline');
	if (!counts) return hasFailed ? messageGlance('Unavailable') : loadingGlance;
	return {
		value: { amount: formatCount(counts.runningContainers) },
		caption: `of ${formatCount(counts.totalContainers)} running`,
		rows: ringGauges(environmentGauges(stats), () => true).map((gauge) => ({
			id: gauge.title,
			label: gauge.title === 'Temp' ? 'Temperature' : gauge.title,
			text: gauge.valueText ?? ringValueText(gauge.percent),
			fraction: (gauge.percent ?? 0) / 100,
			tint: gauge.tint
		}))
	};
}
