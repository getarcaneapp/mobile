import { create } from 'zustand';

import type { ResourceUpdateFilter } from '@/features/containers/container-model';
import type { ListEnvironment } from '@/stores/environments-store';

import type { ListSortOrder, ProjectStatusFilter, ProjectTagOption } from './project-model';

export type ProjectsFilterState = {
	statusFilter: ProjectStatusFilter;
	updateFilter: ResourceUpdateFilter;
	tagFilter: string[];
	tagOptions: ProjectTagOption[];
	sortOrder: ListSortOrder;
	listEnvironments: ListEnvironment[];
};

export const defaultProjectsFilter: ProjectsFilterState = {
	statusFilter: 'All',
	updateFilter: 'all',
	tagFilter: [],
	tagOptions: [],
	sortOrder: 'ascending',
	listEnvironments: []
};

type Store = {
	lists: Record<string, ProjectsFilterState>;
	update: (key: string, patch: Partial<ProjectsFilterState>) => void;
	remove: (key: string) => void;
};

export const useProjectsFilterStore = create<Store>((set) => ({
	lists: {},
	update: (key, patch) =>
		set((s) => ({
			lists: { ...s.lists, [key]: { ...(s.lists[key] ?? defaultProjectsFilter), ...patch } }
		})),
	remove: (key) =>
		set((s) => {
			const { [key]: _removed, ...rest } = s.lists;
			return { lists: rest };
		})
}));

export function useProjectsFilter(key: string): ProjectsFilterState {
	return useProjectsFilterStore((s) => s.lists[key] ?? defaultProjectsFilter);
}
