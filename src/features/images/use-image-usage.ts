import { useEffect, useMemo, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { PaginationLoader, resourcePage } from '@/core/networking/pagination-loader';
import { useProjectNavigation } from '@/features/projects/project-routes';
import { useSwarmNavigation } from '@/features/swarm/swarm-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';

import {
	imageUsageGroups,
	imageUsageSubtitle,
	resolveUsageProject,
	type ImageUsageGroup
} from './image-usage';

async function loadProjects(client: ArcaneClient, environmentID: EnvironmentID) {
	try {
		return await PaginationLoader.collect<ProjectDetails>(async (start, limit) =>
			resourcePage(await client.projects.list({ envID: environmentID, query: { start, limit } }))
		);
	} catch {
		return undefined;
	}
}

async function loadStackNames(client: ArcaneClient, environmentID: EnvironmentID) {
	try {
		const stacks = await PaginationLoader.collect(async (start, limit) =>
			resourcePage(await client.swarm.listStacks({ envID: environmentID, start, limit }))
		);
		return new Set(stacks.map((stack) => stack.name));
	} catch {
		return undefined;
	}
}

export type ImageUsageRow = {
	group: ImageUsageGroup;
	subtitle: string;
	open?: () => void;
};

export function useImageUsage(environmentID: EnvironmentID, containers: ContainerSummary[]) {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const can = usePermissionCheck();
	const projectNav = useProjectNavigation();
	const swarmNav = useSwarmNavigation();
	const groups = useMemo(() => imageUsageGroups(containers), [containers]);
	const hasProjects = groups.some((group) => group.kind === 'project');
	const hasStacks = groups.some((group) => group.kind === 'stack');
	const canReadProjects =
		can(Permission.Projects.list, environmentID) && can(Permission.Projects.read, environmentID);
	const canReadStacks = can(Permission.Swarm.read, environmentID);
	const [projects, setProjects] = useState<ProjectDetails[]>();
	const [stackNames, setStackNames] = useState<Set<string>>();

	useEffect(() => {
		if (!client || !isV3 || !hasProjects || !canReadProjects) return;
		let cancelled = false;
		void loadProjects(client, environmentID).then((loaded) => {
			if (!cancelled) setProjects(loaded);
		});
		return () => {
			cancelled = true;
		};
	}, [client, isV3, hasProjects, canReadProjects, environmentID]);

	useEffect(() => {
		if (!client || !isV3 || !hasStacks || !canReadStacks) return;
		let cancelled = false;
		void loadStackNames(client, environmentID).then((loaded) => {
			if (!cancelled) setStackNames(loaded);
		});
		return () => {
			cancelled = true;
		};
	}, [client, isV3, hasStacks, canReadStacks, environmentID]);

	if (!isV3) return [];
	return groups.map((group): ImageUsageRow => {
		if (group.kind === 'stack') {
			const linked = stackNames?.has(group.name) ?? false;
			return {
				group,
				subtitle: imageUsageSubtitle(group, undefined),
				open: linked ? () => swarmNav.openStack(environmentID, group.name) : undefined
			};
		}
		const project = projects ? resolveUsageProject(group, projects) : undefined;
		return {
			group,
			subtitle: imageUsageSubtitle(group, projects ? project !== undefined : undefined),
			open: project ? () => projectNav.openDetail(environmentID, project) : undefined
		};
	});
}
