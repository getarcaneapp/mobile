import { useEffect, useEffectEvent, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { ListUX } from '@/ui/components/paginated-list.types';

import type { ComposeEntryKind } from './model/compose-entry-draft';

type NamesPage = { names: string[]; hasMore: boolean } | { errorMessage: string };
type Loaded = { key: string; names: string[]; hasMore: boolean; errorMessage?: string };

async function fetchNames(
	client: ArcaneClient,
	isVolume: boolean,
	environmentID: EnvironmentID,
	search: string,
	start: number
): Promise<NamesPage> {
	const query = {
		search: search === '' ? undefined : search,
		start,
		limit: ListUX.pageSizeDefault,
		sortBy: 'name',
		sortOrder: 'asc' as const
	};
	try {
		const response = isVolume
			? await client.volumes.list({ envID: environmentID, query })
			: await client.networks.list({ envID: environmentID, query });
		return {
			names: response.data.map((item) => item.name),
			hasMore: start + response.data.length < response.pagination.totalItems
		};
	} catch (error) {
		return { errorMessage: friendlyErrorMessage(error) };
	}
}

export function useResourceNames(kind: ComposeEntryKind, search: string) {
	const isVolume = kind === 'mount';
	const environmentID = useClientManager((s) => s.activeEnvironmentID);
	const session = useClientManager((s) => s.cacheSessionIdentity);
	const permitted = usePermission(
		isVolume ? Permission.Volumes.list : Permission.Networks.list,
		environmentID
	);
	const canList = (isVolume || kind === 'network') && permitted;
	const [attempt, setAttempt] = useState(0);
	const [loaded, setLoaded] = useState<Loaded>();
	const [loadingMoreKey, setLoadingMoreKey] = useState<string>();
	const key = JSON.stringify([session, environmentID, isVolume, search, attempt]);
	const current = loaded?.key === key ? loaded : undefined;
	const names = current?.names ?? [];

	const loadFirst = useEffectEvent(async (signal: AbortSignal) => {
		const client = useClientManager.getState().client;
		const page = client
			? await fetchNames(client.withSignal(signal), isVolume, environmentID, search, 0)
			: { names: [], hasMore: false };
		if (signal.aborted) return;
		setLoaded({ key, names: [], hasMore: false, ...page });
	});

	useEffect(() => {
		if (!canList) return;
		const controller = new AbortController();
		const timer = setTimeout(() => void loadFirst(controller.signal), ListUX.searchDebounce);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [canList, key]);

	const loadMore = async () => {
		const client = useClientManager.getState().client;
		if (!client || !current || loadingMoreKey === key) return;
		setLoadingMoreKey(key);
		const page = await fetchNames(client, isVolume, environmentID, search, names.length);
		setLoaded((state) => {
			if (state?.key !== key) return state;
			if ('errorMessage' in page) return { ...state, errorMessage: page.errorMessage };
			return {
				key,
				names: [...new Set([...state.names, ...page.names])],
				hasMore: page.hasMore
			};
		});
		setLoadingMoreKey((pending) => (pending === key ? undefined : pending));
	};

	return {
		canList,
		names,
		hasMore: current?.hasMore ?? false,
		isLoading: canList && (!current || loadingMoreKey === key),
		errorMessage: current?.errorMessage,
		loadMore: () => void loadMore(),
		retry: () => (names.length === 0 ? setAttempt((value) => value + 1) : void loadMore())
	};
}
