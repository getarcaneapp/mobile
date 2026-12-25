import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

import type { Identifiable } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { PaginatedResponse } from '@/sdk/pagination/PaginatedResponse';
import { useClientManager } from '@/stores/client-manager';
import {
	listCacheKey,
	useEnvironmentPagedList,
	type EnvironmentFetch
} from '@/stores/environment-paged-list';
import { showToast, Toasts } from '@/ui/toast';

import { useOnChange } from '@/features/containers/hooks';

import { usePodmanVersion } from './podman-common';

export type PodmanPageFetcher<Value> = (
	client: ArcaneClient,
	args: { envID: EnvironmentID; search?: string; start: number; limit: number }
) => Promise<PaginatedResponse<Value>>;

export function usePodmanPagedList<Value extends Identifiable>(
	environmentID: EnvironmentID,
	fetcher: PodmanPageFetcher<Value>,
	search = ''
) {
	const client = useClientManager((s) => s.client);
	const [list, snapshot] = useEnvironmentPagedList<Value>(50);
	const latest = useRef({ fetcher, search });
	useLayoutEffect(() => {
		latest.current = { fetcher, search };
	});

	const fetch = useCallback((): EnvironmentFetch<Value> | undefined => {
		const current = useClientManager.getState().client;
		if (!current) return undefined;
		const { fetcher: fetchPage, search: query } = latest.current;
		return async (envID, start, limit) => {
			const response = await fetchPage(current, {
				envID,
				search: query === '' ? undefined : query,
				start,
				limit
			});
			return { items: response.data, pagination: response.pagination };
		};
	}, []);

	const load = useCallback(async () => {
		const f = fetch();
		if (!f) return;
		await list.reload([{ id: environmentID }], f, {
			preservingLoadedRange: true,
			localKey: listCacheKey('podman', environmentID, false, [latest.current.search]).key
		});
		const { items, errorMessage } = list.getSnapshot();
		if (items.length > 0 && errorMessage !== undefined) showToast(Toasts.error(errorMessage));
	}, [fetch, list, environmentID]);

	const loadMore = useCallback(() => list.loadMore(), [list]);

	useEffect(() => {
		void load();
	}, [load, client]);
	useOnChange(search, () => void load());
	useOnChange(usePodmanVersion(environmentID), () => void load());

	return { list, snapshot, items: snapshot.items, load, loadMore };
}
