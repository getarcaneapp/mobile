import { create } from 'zustand';

import type { ListSortOrder } from '@/core/list-sort-order';

import type { NetworkTypeFilter } from './network-model';

export type NetworksFilterState = {
	typeFilter: NetworkTypeFilter;
	sortOrder: ListSortOrder;
};

export const defaultNetworksFilter: NetworksFilterState = {
	typeFilter: 'All',
	sortOrder: 'ascending'
};

type Store = {
	lists: Record<string, NetworksFilterState>;
	update: (key: string, patch: Partial<NetworksFilterState>) => void;
	remove: (key: string) => void;
};

export const useNetworksFilterStore = create<Store>((set) => ({
	lists: {},
	update: (key, patch) =>
		set((s) => ({
			lists: { ...s.lists, [key]: { ...(s.lists[key] ?? defaultNetworksFilter), ...patch } }
		})),
	remove: (key) =>
		set((s) => {
			const { [key]: _removed, ...rest } = s.lists;
			return { lists: rest };
		})
}));

export function useNetworksFilter(key: string): NetworksFilterState {
	return useNetworksFilterStore((s) => s.lists[key] ?? defaultNetworksFilter);
}

export function activeNetworkFilterCount(filter: NetworksFilterState) {
	return filter.typeFilter !== 'All' ? 1 : 0;
}
