import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import {
	PaginationLoader,
	ProgressivePaginationState,
	type Identifiable
} from '@/core/networking/pagination-loader';
import type { PaginatedResponse } from '@/sdk/pagination/PaginatedResponse';

import { fetchLoadedSpan } from './fetch-loaded-span';

export type ProgressivePageFetch<Item> = (
	search: string | undefined,
	start: number,
	limit: number
) => Promise<PaginatedResponse<Item>>;

const runBeforeFirstPage = (beforeFirstPage: (() => Promise<void>) | undefined) =>
	beforeFirstPage?.();

export function useProgressiveList<Item extends Identifiable>({
	pageSize,
	search,
	fetchPage,
	beforeFirstPage
}: {
	pageSize: number;
	search: string;
	fetchPage: ProgressivePageFetch<Item> | undefined;
	beforeFirstPage?: () => Promise<void>;
}) {
	const [items, setItemsState] = useState<Item[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [isLoadingMore, setIsLoadingMoreState] = useState(false);
	const [loadMoreError, setLoadMoreError] = useState<string>();
	const [pagination, setPaginationState] = useState(ProgressivePaginationState.initial);

	const itemsRef = useRef(items);
	const paginationRef = useRef(pagination);
	const loadingMoreRef = useRef(false);
	const loadedSearchRef = useRef<string | undefined>(undefined);
	const latest = useRef({ search, fetchPage, beforeFirstPage });
	useLayoutEffect(() => {
		latest.current = { search, fetchPage, beforeFirstPage };
	});

	const setItems = useCallback((next: Item[]) => {
		itemsRef.current = next;
		setItemsState(next);
	}, []);
	const setPagination = useCallback((next: ProgressivePaginationState) => {
		paginationRef.current = next;
		setPaginationState(next);
	}, []);
	const setIsLoadingMore = useCallback((value: boolean) => {
		loadingMoreRef.current = value;
		setIsLoadingMoreState(value);
	}, []);

	const applyPage = useCallback(
		(
			response: PaginatedResponse<Item>,
			reset: boolean,
			requestedStart: number,
			generation: number
		) => {
			const next = ProgressivePaginationState.receive(paginationRef.current, {
				pagination: response.pagination,
				itemCount: response.data.length,
				requestedStart,
				requestedLimit: pageSize,
				generation
			});
			if (!next) return;
			setPagination(next);
			setItems(PaginationLoader.merge(itemsRef.current, response.data, reset));
			setLoadMoreError(undefined);
		},
		[pageSize, setItems, setPagination]
	);

	const query = useCallback(
		() => (latest.current.search === '' ? undefined : latest.current.search),
		[]
	);

	const load = useCallback(async () => {
		const fetch = latest.current.fetchPage;
		if (!fetch) return;
		const reset = ProgressivePaginationState.reset(paginationRef.current);
		setPagination(reset);
		const generation = reset.generation;
		const search = latest.current.search;
		const keepCount = loadedSearchRef.current === search ? itemsRef.current.length : 0;
		loadedSearchRef.current = search;
		const searchQuery = query();
		setIsLoadingMore(false);
		if (itemsRef.current.length === 0) setIsLoading(true);
		setErrorMessage(undefined);
		setLoadMoreError(undefined);
		await withCleanup(
			async () => {
				try {
					const [response] = await Promise.all([
						fetchLoadedSpan(
							(start, limit) => fetch(searchQuery, start, limit),
							keepCount,
							pageSize
						),
						runBeforeFirstPage(latest.current.beforeFirstPage)
					]);
					applyPage(response, true, 0, generation);
				} catch (error) {
					if (!ProgressivePaginationState.accepts(paginationRef.current, generation)) return;
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => {
				if (ProgressivePaginationState.accepts(paginationRef.current, generation))
					setIsLoading(false);
			}
		);
	}, [pageSize, applyPage, setPagination, setIsLoadingMore, query]);

	const loadMore = useCallback(async () => {
		const fetch = latest.current.fetchPage;
		const state = paginationRef.current;
		if (!state.hasMore || loadingMoreRef.current || !fetch) return;
		setIsLoadingMore(true);
		setLoadMoreError(undefined);
		const generation = state.generation;
		const start = state.nextStart;
		await withCleanup(
			async () => {
				try {
					const response = await fetch(query(), start, pageSize);
					applyPage(response, false, start, generation);
				} catch (error) {
					if (!ProgressivePaginationState.accepts(paginationRef.current, generation)) return;
					setLoadMoreError(friendlyErrorMessage(error));
				}
			},
			() => {
				if (ProgressivePaginationState.accepts(paginationRef.current, generation))
					setIsLoadingMore(false);
			}
		);
	}, [pageSize, applyPage, setIsLoadingMore, query]);

	const removeItem = useCallback(
		(id: string) => setItems(itemsRef.current.filter((item) => item.id !== id)),
		[setItems]
	);

	return {
		items,
		isLoading,
		errorMessage,
		isLoadingMore,
		loadMoreError,
		hasMore: pagination.hasMore,
		totalItems: pagination.totalItems,
		load,
		loadMore,
		removeItem
	};
}
