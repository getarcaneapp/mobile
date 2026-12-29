import { useFocusEffect } from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';

import type { EnvironmentID } from '@/sdk/client/environment';
import type { PortMapping } from '@/sdk/models/port/PortMapping';
import { resourcePage } from '@/core/networking/pagination-loader';
import { useClientManager } from '@/stores/client-manager';
import { listCacheKey, useEnvironmentPagedList } from '@/stores/environment-paged-list';
import { useEnvironmentFilter, useEnvironmentsStore } from '@/stores/environments-store';
import { systemColors } from '@/theme/colors';

import { useDebounced, useOnChange } from '@/features/containers/hooks';
import { screenCache, useTabRouter } from '@/features/networks/tab-routes';

import { loadMorePorts, mergePortItems, portGroups, type PortItem } from './port-rows';

const pageSize = 50;

export function protocolTint(port: PortMapping) {
	switch (port.protocol.toLowerCase()) {
		case 'tcp':
			return systemColors.blue;
		case 'udp':
			return systemColors.purple;
		case 'sctp':
			return systemColors.pink;
		default:
			return systemColors.gray;
	}
}

export const portCacheKey = (id: string) => `port:${id}`;

export type PortsListProps = { environmentID: EnvironmentID; allEnvironments?: boolean };

export function usePortsList({ environmentID, allEnvironments = false }: PortsListProps) {
	const nav = useTabRouter();
	const client = useClientManager((s) => s.client);
	const [searchText, setSearchText] = useState('');
	const debouncedSearch = useDebounced(searchText, 200);
	const [list, snapshot] = useEnvironmentPagedList<PortMapping>(pageSize);
	const ports = useMemo(() => mergePortItems(snapshot.items), [snapshot.items]);

	const searchRef = useRef(debouncedSearch);
	useLayoutEffect(() => {
		searchRef.current = debouncedSearch;
	});

	const load = useCallback(
		async (preservingLoadedRange = false) => {
			const environments = await useEnvironmentsStore
				.getState()
				.listEnvironments(environmentID, allEnvironments);
			const current = useClientManager.getState().client;
			if (!current) return;
			const search = searchRef.current || undefined;
			await list.reload(
				environments,
				async (envID, start, limit) =>
					resourcePage(await current.ports.list({ envID, query: { search, start, limit } })),
				{
					preservingLoadedRange,
					aggregates: true,
					localKey: listCacheKey('ports', environmentID, allEnvironments, [search]).key
				}
			);
		},
		[list, environmentID, allEnvironments]
	);

	const loadMore = useCallback(() => loadMorePorts(list), [list]);

	useFocusEffect(
		useCallback(() => {
			void load(true);
		}, [load])
	);
	useOnChange(debouncedSearch, () => void load());
	useOnChange(client, () => void load());
	useOnChange(useEnvironmentFilter(), () => void load());

	const sections = useMemo(() => portGroups(ports, debouncedSearch), [ports, debouncedSearch]);

	return {
		snapshot,
		ports,
		sections,
		setSearchText,
		load,
		loadMore,
		refresh: () => load(),
		openDetail: (port: PortItem) => {
			screenCache.set(portCacheKey(port.id), port);
			nav.push(`port/${encodeURIComponent(port.id)}`, { envID: port.environmentID });
		}
	};
}

export type PortsListModel = ReturnType<typeof usePortsList>;
