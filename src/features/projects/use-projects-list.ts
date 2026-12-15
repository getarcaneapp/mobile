import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useAdvancedFeatures } from '@/core/advanced-features';
import { performAllEnvironmentsMaintenance } from '@/core/all-environments-actions';
import { hasPermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { cachedClient } from '@/core/networking/use-cached-client';
import { nextInstanceKey } from '@/core/with-cleanup';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { Permission } from '@/sdk/models/role/Permission';
import { useAllEnvironmentsOperationStore } from '@/stores/all-environments-operation-store';
import { useClientManager } from '@/stores/client-manager';
import {
	pinnedEnvironmentItemIDs,
	toggleEnvironmentItemPin,
	useEnvironmentPagedList,
	type EnvironmentFetch,
	type EnvironmentItem
} from '@/stores/environment-paged-list';
import { useEnvironmentsStore, type ListEnvironment } from '@/stores/environments-store';
import { projectsListFetch, projectsListKey } from '@/stores/resource-list-queries';
import { usePinnedItemsStore } from '@/stores/pinned-items-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import {
	useAllEnvironmentsMaintenanceConfirmation,
	type AllEnvironmentsMaintenanceAction
} from '@/ui/components/all-environments-maintenance';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { lightHaptic } from '@/features/containers/container-actions';
import { useDebounced, useOnChange } from '@/features/containers/hooks';

import { computeProjectSections, type ProjectSection } from './project-model';
import { useProjectNavigation } from './project-routes';
import { useResourceFilters } from '@/ui/components/use-resource-filters';
import { useProjectsFilter, useProjectsFilterStore } from './projects-filter-store';

const pageSize = 50;

export type ProjectItem = EnvironmentItem<ProjectDetails>;

export type ProjectsListProps = {
	environmentID: EnvironmentID;
	environmentName: string;
	allEnvironments?: boolean;
};

export function invalidateProjectCaches(environmentID: EnvironmentID, includeContainers = false) {
	const client = useClientManager.getState().client;
	const cached = cachedClient();
	if (!client || !cached) return;
	const path = (suffix: string) => client.rest.environmentPath(environmentID, suffix);
	cached.invalidate(environmentID, [
		path('projects') + '*',
		path('projects/*'),
		...(includeContainers ? [path('containers'), path('containers/*')] : [])
	]);
}

export function useProjectsList({ environmentID, allEnvironments = false }: ProjectsListProps) {
	const nav = useProjectNavigation();
	const client = useClientManager((s) => s.client);
	const [listKey] = useState(() => nextInstanceKey('projects'));
	const filter = useProjectsFilter(listKey);
	const updateFilter = useProjectsFilterStore((s) => s.update);
	useEffect(() => () => useProjectsFilterStore.getState().remove(listKey), [listKey]);

	const controls = useResourceFilters(allEnvironments, [
		filter.statusFilter !== 'All' && {
			title: filter.statusFilter,
			onPress: () => updateFilter(listKey, { statusFilter: 'All' })
		},
		filter.updateFilter !== 'all' && {
			title: 'Has Updates',
			onPress: () => updateFilter(listKey, { updateFilter: 'all' })
		},
		filter.tagFilter.length > 0 && {
			title: `Tags: ${filter.tagFilter.join(', ')}`,
			onPress: () => updateFilter(listKey, { tagFilter: [] })
		}
	]);
	const debouncedSearch = useDebounced(controls.searchText, 200);

	const [list, snapshot] = useEnvironmentPagedList<ProjectDetails>(pageSize, () =>
		projectsListKey(environmentID, allEnvironments, filter.tagFilter)
	);
	const projects = snapshot.items;
	const pinVersion = usePinnedItemsStore((s) => s.version);
	const environments = useEnvironmentsStore((s) => s.environments);

	const [pendingDelete, setPendingDelete] = useState<ProjectItem>();
	const [actionErrorMessage, setActionErrorMessage] = useState<string>();
	const [pendingMaintenance, setPendingMaintenance] = useState<AllEnvironmentsMaintenanceAction>();
	const isOperationRunning = useAllEnvironmentsOperationStore((s) => s.isRunning);

	const listEnvironments: ListEnvironment[] = useMemo(
		() => (allEnvironments ? snapshot.environments : [{ id: environmentID }]),
		[allEnvironments, snapshot.environments, environmentID]
	);

	useEffect(() => {
		updateFilter(listKey, { listEnvironments });
	}, [listKey, listEnvironments, updateFilter]);

	const tagsRef = useRef(filter.tagFilter);
	const tagFilter = filter.tagFilter;
	useLayoutEffect(() => {
		tagsRef.current = tagFilter;
	});

	const projectsPage = useCallback((): EnvironmentFetch<ProjectDetails> | undefined => {
		const current = useClientManager.getState().client;
		return current ? projectsListFetch(current, tagsRef.current) : undefined;
	}, []);

	const loadProjects = useCallback(
		async (preservingLoadedRange = false) => {
			const fetch = projectsPage();
			if (!fetch) return;
			const lists = await useEnvironmentsStore
				.getState()
				.listEnvironments(environmentID, allEnvironments);
			await list.reload(lists, fetch, {
				preservingLoadedRange,
				aggregates: true,
				cacheKey: projectsListKey(environmentID, allEnvironments, tagsRef.current),
				unavailableMessage: useEnvironmentsStore.getState().catalogError(allEnvironments)
			});
		},
		[projectsPage, list, environmentID, allEnvironments]
	);

	const loadMore = useCallback(async () => {
		const fetch = projectsPage();
		if (fetch) await list.loadMore(fetch);
	}, [projectsPage, list]);

	useFocusEffect(
		useCallback(() => {
			void loadProjects(true);
		}, [loadProjects])
	);

	const mutationVersion = useResourceMutationStore((s) =>
		(allEnvironments ? snapshot.environments.map((e) => e.id) : [environmentID]).reduce(
			(total, id) => total + (s.versions[`projects::${id}`] ?? 0),
			0
		)
	);
	useOnChange(mutationVersion, () => void loadProjects(true));
	useOnChange(filter.tagFilter.join(','), () => void loadProjects());
	useOnChange(client, () => void loadProjects());
	useOnChange(controls.environmentFilter, () => void loadProjects());

	const pinnedIDs = useMemo(() => {
		void pinVersion;
		return pinnedEnvironmentItemIDs('project', projects);
	}, [projects, pinVersion]);

	const sections: ProjectSection<ProjectItem>[] = useMemo(
		() =>
			computeProjectSections(
				projects,
				{
					search: debouncedSearch,
					statusFilter: filter.statusFilter,
					updateFilter: filter.updateFilter,
					sortOrder: filter.sortOrder
				},
				pinnedIDs
			),
		[
			projects,
			debouncedSearch,
			filter.statusFilter,
			filter.updateFilter,
			filter.sortOrder,
			pinnedIDs
		]
	);

	useClientManager((s) => s.accessGeneration);
	const canBrowseTemplates = useClientManager(
		() =>
			hasPermission(Permission.Templates.list, null) &&
			hasPermission(Permission.Templates.read, null)
	);
	const [canCreateProject] = useAdvancedFeatures();
	const createEnvironments = useClientManager(
		useShallow(() =>
			listEnvironments.filter((e) => hasPermission(Permission.Projects.create, e.id))
		)
	);
	const enabledEnvironments = environments.filter((e) => e.enabled);

	const togglePin = useCallback((item: ProjectItem) => {
		lightHaptic();
		toggleEnvironmentItemPin(item, 'project');
	}, []);

	const togglePinAfterSwipe = useCallback(
		(item: ProjectItem) => setTimeout(() => togglePin(item), 250),
		[togglePin]
	);

	const deleteProject = async (item: ProjectItem, removeFiles: boolean) => {
		const current = useClientManager.getState().client;
		if (!current) return;
		setPendingDelete(undefined);
		try {
			await current.projects.destroy({
				envID: item.environmentID,
				projectID: item.value.id,
				options: { removeFiles, removeVolumes: false }
			});
			list.updateItems((items) => items.filter((other) => other.id !== item.id));
			invalidateProjectCaches(item.environmentID);
			useResourceMutationStore.getState().markChanged('projects', item.environmentID);
			showToast(Toasts.success('Project deleted'));
		} catch (error) {
			setActionErrorMessage(friendlyErrorMessage(error));
		}
	};

	useItemDeleteConfirmation(pendingDelete, setPendingDelete, (item) => ({
		title: 'Delete Project',
		message: 'Remove the project from Arcane, or also remove its files from disk.',
		icon: 'trash',
		actions: [
			{ title: 'Delete', action: () => void deleteProject(item, false) },
			{ title: 'Delete and Remove Files', action: () => void deleteProject(item, true) }
		],
		dismissOnConfirm: false
	}));

	useEffect(() => {
		if (actionErrorMessage === undefined) return;
		showToast(Toasts.error(actionErrorMessage));
		setActionErrorMessage(undefined);
	}, [actionErrorMessage]);

	useAllEnvironmentsMaintenanceConfirmation(pendingMaintenance, setPendingMaintenance, (action) => {
		void performAllEnvironmentsMaintenance(action, enabledEnvironments);
	});

	return {
		listKey,
		allEnvironments,
		environmentID,
		snapshot,
		projects,
		sections,
		pinnedIDs,
		...controls,
		filter,
		openFilter: () => nav.openFilter(listKey),
		loadProjects,
		loadMore,
		refresh: () => loadProjects(),
		openDetail: (item: ProjectItem) => nav.openDetail(item.environmentID, item.value),
		togglePin,
		togglePinAfterSwipe,
		requestDelete: setPendingDelete,
		canBrowseTemplates,
		openTemplates: nav.openTemplates,
		listEnvironments,
		createEnvironments,
		canCreateProject,
		presentCreateProject: (envID: EnvironmentID) => nav.openCreate(envID),
		openArchived: nav.openArchived,
		isOperationRunning,
		selectMaintenance: setPendingMaintenance
	};
}

export type ProjectsListModel = ReturnType<typeof useProjectsList>;
