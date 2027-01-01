import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { cachedClient } from '@/core/networking/use-cached-client';
import { withCleanup } from '@/core/with-cleanup';
import { lightHaptic, performListAction } from '@/features/containers/container-actions';
import { useContainerNavigation } from '@/features/containers/container-routes';
import { useProjectNavigation } from '@/features/projects/project-routes';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { usePinnedItemsStore } from '@/stores/pinned-items-store';
import { useResourceMutationStore, useResourceVersion } from '@/stores/resource-mutation-store';
import { systemColors } from '@/theme/colors';
import { showToast, Toasts } from '@/ui/toast';

import {
	canRunPinnedPrimaryAction,
	capitalized,
	containerDisplayName,
	containerHealth,
	containerIsRunning,
	pinnedQuickActions,
	projectIsRunning,
	type PinnedPermissions,
	type PinnedQuickAction,
	type PinnedQuickActionKind
} from './dashboard-logic';

export type DashboardPinnedItem =
	| { kind: 'container'; container: ContainerSummary }
	| { kind: 'project'; project: ProjectDetails };

export const PinnedItem = {
	id: (item: DashboardPinnedItem) =>
		item.kind === 'container' ? `container-${item.container.id}` : `project-${item.project.id}`,
	title: (item: DashboardPinnedItem) =>
		item.kind === 'container' ? containerDisplayName(item.container) : item.project.name,
	isRunning: (item: DashboardPinnedItem) =>
		item.kind === 'container' ? containerIsRunning(item.container) : projectIsRunning(item.project),
	status: (item: DashboardPinnedItem) =>
		item.kind === 'container'
			? containerIsRunning(item.container)
				? (containerHealth(item.container.status)?.label ?? 'Running')
				: 'Stopped'
			: capitalized(item.project.status),
	statusTint: (item: DashboardPinnedItem) => {
		if (!PinnedItem.isRunning(item)) return undefined;
		const health = item.kind === 'container' ? containerHealth(item.container.status) : undefined;
		return systemColors[health?.color ?? 'green'];
	},
	icon: (item: DashboardPinnedItem) =>
		item.kind === 'container' ? 'cube.box.fill' : 'folder.fill',
	tint: (item: DashboardPinnedItem) =>
		item.kind === 'container' ? systemColors.orange : systemColors.blue,
	actionTitle: (item: DashboardPinnedItem) => {
		const running = PinnedItem.isRunning(item);
		return item.kind === 'container'
			? running
				? 'Stop Container'
				: 'Start Container'
			: running
				? 'Stop Project'
				: 'Deploy Project';
	},
	actionSystemImage: (item: DashboardPinnedItem) =>
		PinnedItem.isRunning(item) ? 'stop.fill' : 'play.fill',
	actionTint: (item: DashboardPinnedItem) =>
		PinnedItem.isRunning(item) ? systemColors.red : systemColors.green
} as const;

const projectActionTitle = {
	start: 'Project deployed',
	stop: 'Project stopped',
	restart: 'Project restarted'
} as const;

export async function runProjectAction(
	environmentID: string,
	projectID: string,
	action: keyof typeof projectActionTitle
) {
	const client = useClientManager.getState().client;
	if (!client) return;
	const cached = cachedClient();
	const mutations = useResourceMutationStore.getState();
	const args = { envID: environmentID, projectID };
	try {
		if (action === 'start') await client.projects.deploy(args);
		else if (action === 'stop') await client.projects.down(args);
		else await client.projects.restart(args);
		showToast(Toasts.success(projectActionTitle[action]));
		cached?.invalidate(environmentID, [
			client.rest.environmentPath(environmentID, 'projects') + '*',
			client.rest.environmentPath(environmentID, 'projects/*')
		]);
		mutations.markChanged('projects', environmentID);
	} catch (error) {
		showToast(Toasts.error(friendlyErrorMessage(error)));
	}
}

export function useDashboardPinned(refreshToken: number) {
	const environmentID = useClientManager((s) => s.activeEnvironmentID);
	const can = usePermissionCheck();
	const containerNav = useContainerNavigation();
	const projectNav = useProjectNavigation();
	const pinVersion = usePinnedItemsStore((s) => s.version);
	const containerVersion = useResourceVersion('containers', environmentID);
	const projectVersion = useResourceVersion('projects', environmentID);

	const permissions: PinnedPermissions = {
		canContainerLogs: can(Permission.Containers.logs, environmentID),
		canContainerStart: can(Permission.Containers.start, environmentID),
		canContainerStop: can(Permission.Containers.stop, environmentID),
		canContainerRestart: can(Permission.Containers.restart, environmentID),
		canProjectLogs: can(Permission.Projects.logs, environmentID),
		canProjectDeploy: can(Permission.Projects.deploy, environmentID),
		canProjectDown: can(Permission.Projects.down, environmentID)
	};

	const [containers, setContainers] = useState<ContainerSummary[]>([]);
	const [projects, setProjects] = useState<ProjectDetails[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [runningID, setRunningID] = useState<string>();
	const generation = useRef(0);
	const itemCount = useRef(0);

	const items: DashboardPinnedItem[] = [
		...containers.map((container) => ({ kind: 'container' as const, container })),
		...projects.map((project) => ({ kind: 'project' as const, project }))
	];
	useLayoutEffect(() => {
		itemCount.current = items.length;
	});

	useEffect(() => {
		let cancelled = false;
		const load = async () => {
			const client = useClientManager.getState().client;
			const cached = cachedClient();
			if (!client || !cached) return;
			const requested = environmentID;
			generation.current += 1;
			const mine = generation.current;
			if (itemCount.current === 0) setIsLoading(true);
			const pins = usePinnedItemsStore.getState();
			const pinnedContainers = pins.pinnedIDs('container', requested);
			const pinnedProjects = pins.pinnedIDs('project', requested);
			const [nextContainers, nextProjects] = await Promise.all([
				pinnedContainers.size === 0
					? Promise.resolve([] as ContainerSummary[])
					: cached
							.getAllPages<ContainerSummary>(
								client.rest.environmentPath(requested, 'containers'),
								requested,
								async (start, limit, signal) => {
									const response = await client.withSignal(signal).containers.list({
										envID: requested,
										query: { start, limit }
									});
									return { items: response.data, pagination: response.pagination };
								}
							)
							.then((all) => all.filter((c) => pinnedContainers.has(c.id)))
							.catch(() => undefined),
				pinnedProjects.size === 0
					? Promise.resolve([] as ProjectDetails[])
					: cached
							.getAllPages<ProjectDetails>(
								client.rest.environmentPath(requested, 'projects'),
								requested,
								async (start, limit, signal) => {
									const response = await client.withSignal(signal).projects.list({
										envID: requested,
										query: { start, limit }
									});
									return { items: response.data, pagination: response.pagination };
								}
							)
							.then((all) => all.filter((p) => pinnedProjects.has(p.id)))
							.catch(() => undefined)
			]);
			if (generation.current === mine) setIsLoading(false);
			if (
				cancelled ||
				generation.current !== mine ||
				requested !== useClientManager.getState().activeEnvironmentID
			)
				return;
			setContainers(
				(current) => nextContainers ?? current.filter((c) => pinnedContainers.has(c.id))
			);
			setProjects((current) => nextProjects ?? current.filter((p) => pinnedProjects.has(p.id)));
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [environmentID, pinVersion, containerVersion, projectVersion, refreshToken]);

	const runContainerAction = async (
		container: ContainerSummary,
		action: 'start' | 'stop' | 'restart'
	) => {
		if (!useClientManager.getState().client || runningID !== undefined) return;
		lightHaptic();
		setRunningID(`container-${container.id}`);
		await withCleanup(
			() => performListAction(action, environmentID, container.id),
			() => setRunningID(undefined)
		);
	};

	const runAction = async (item: DashboardPinnedItem) => {
		if (!canRunPinnedPrimaryAction(item, permissions)) return;
		if (item.kind === 'container') {
			await runContainerAction(
				item.container,
				containerIsRunning(item.container) ? 'stop' : 'start'
			);
			return;
		}
		if (!useClientManager.getState().client || runningID !== undefined) return;
		setRunningID(PinnedItem.id(item));
		await withCleanup(
			() =>
				runProjectAction(
					environmentID,
					item.project.id,
					projectIsRunning(item.project) ? 'stop' : 'start'
				),
			() => setRunningID(undefined)
		);
	};

	const runQuickAction = (
		item: DashboardPinnedItem,
		kind: PinnedQuickActionKind,
		open: (item: DashboardPinnedItem) => void
	) => {
		if (kind === 'open') {
			open(item);
			return;
		}
		if (kind === 'logs') {
			if (item.kind === 'container') {
				containerNav.openLogs(
					environmentID,
					item.container.id,
					containerDisplayName(item.container)
				);
			} else {
				projectNav.openLogs(environmentID, item.project.id, item.project.name);
			}
			return;
		}
		if (item.kind === 'container') {
			void runContainerAction(item.container, kind);
		}
	};

	const canRunPrimaryAction = (item: DashboardPinnedItem) =>
		canRunPinnedPrimaryAction(item, permissions);

	const quickActionsFor = (item: DashboardPinnedItem): PinnedQuickAction[] =>
		pinnedQuickActions(item, permissions);

	return {
		items,
		isLoading,
		runningID,
		runAction,
		canRunPrimaryAction,
		quickActionsFor,
		runQuickAction
	};
}
