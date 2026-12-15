import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { systemImage, tabTitle, type AppTab } from '@/core/app-tab';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { useDebounced } from '@/features/containers/hooks';
import { useTabRouter } from '@/features/networks/tab-routes';
import { useMoreDestinations } from '@/features/settings/use-more-destinations';
import { useVisibleTabs } from '@/features/navigation/use-visible-tabs';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ResourceSearchResponse } from '@/sdk/models/search/ResourceSearch';
import { useClientManager } from '@/stores/client-manager';
import { environmentDisplayName, useEnvironmentsStore } from '@/stores/environments-store';

import {
	groupResults,
	searchableResourceTypes,
	type SearchItem,
	type SearchSection
} from './search-resources';

export const searchDebounceMs = 300;
export const resultsPerType = 8;

type ResourceState = {
	query: string;
	response?: ResourceSearchResponse;
	errorMessage?: string;
};

type Outcome =
	| { kind: 'loaded'; response: ResourceSearchResponse }
	| { kind: 'failed'; errorMessage: string }
	| { kind: 'unsupported' }
	| { kind: 'cancelled' };

async function searchResources(
	client: ArcaneClient,
	query: string,
	types: string[],
	activeEnvironmentID: string,
	signal: AbortSignal
): Promise<Outcome> {
	try {
		const environments = await useEnvironmentsStore
			.getState()
			.listEnvironments(activeEnvironmentID, true, { refresh: false });
		const response = await client.search.resources({
			query,
			environmentIDs: environments.map((environment) => environment.id),
			types,
			limit: resultsPerType,
			signal
		});
		return { kind: 'loaded', response };
	} catch (error) {
		if (signal.aborted || isCancellation(error)) return { kind: 'cancelled' };
		if (isArcaneError(error, 'notFound') || isArcaneError(error, 'decoding'))
			return { kind: 'unsupported' };
		return { kind: 'failed', errorMessage: friendlyErrorMessage(error) };
	}
}

export function useGlobalSearch() {
	const router = useRouter();
	const nav = useTabRouter();
	const [query, setQuery] = useState('');
	const trimmed = query.trim();
	const debounced = useDebounced(trimmed, searchDebounceMs);
	const { searchResults, visibleTabs } = useMoreDestinations(trimmed);
	const { available } = useVisibleTabs();
	const client = useClientManager((s) => s.client);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const environments = useEnvironmentsStore((s) => s.environments);
	const [unsupportedClient, setUnsupportedClient] = useState<ArcaneClient>();
	const [state, setState] = useState<ResourceState>({ query: '' });

	const unsupported = client !== undefined && unsupportedClient === client;
	const types = useMemo(() => searchableResourceTypes(available), [available]);
	const typesKey = types.join(',');
	const searchesResources = !unsupported && types.length > 0;

	useEffect(() => {
		if (!client || debounced === '' || typesKey === '' || unsupportedClient === client) return;
		const controller = new AbortController();
		void searchResources(
			client,
			debounced,
			typesKey.split(','),
			activeEnvironmentID,
			controller.signal
		).then((outcome) => {
			if (controller.signal.aborted) return;
			if (outcome.kind === 'loaded') setState({ query: debounced, response: outcome.response });
			else if (outcome.kind === 'failed')
				setState({ query: debounced, errorMessage: outcome.errorMessage });
			else if (outcome.kind === 'unsupported') setUnsupportedClient(client);
		});
		return () => controller.abort();
	}, [client, debounced, typesKey, activeEnvironmentID, unsupportedClient]);

	const current =
		searchesResources && trimmed !== '' && state.query === trimmed ? state : undefined;
	const isLoading = searchesResources && trimmed !== '' && state.query !== trimmed;

	const pageSection = useMemo((): SearchSection | undefined => {
		const tabs = searchResults.flatMap((group) => group.tabs).filter((tab) => tab !== 'search');
		if (tabs.length === 0) return undefined;
		return {
			id: 'pages',
			title: 'Pages',
			items: tabs.map((tab): SearchItem => ({
				id: `page:${tab}`,
				title: tabTitle[tab],
				subtitle: visibleTabs.has(tab) ? 'Tab' : undefined,
				symbol: systemImage[tab],
				tab,
				target: { kind: 'page', tab }
			}))
		};
	}, [searchResults, visibleTabs]);

	const response = current?.response;
	const resourceSections = useMemo(() => {
		if (!response) return [];
		const names = new Map(environments.map((e) => [e.id, environmentDisplayName(e)]));
		return groupResults(response.results, available, (id) => names.get(id));
	}, [response, environments, available]);

	const sections = useMemo(
		() => (pageSection ? [pageSection, ...resourceSections] : resourceSections),
		[pageSection, resourceSections]
	);

	const failedEnvironmentNames = useMemo(() => {
		const names = new Map(environments.map((e) => [e.id, environmentDisplayName(e)]));
		return (response?.failedEnvironments ?? []).map(
			(failure) =>
				names.get(failure.environment.id) ?? failure.environment.name ?? failure.environment.id
		);
	}, [response, environments]);

	const openPage = (tab: AppTab) => {
		if (visibleTabs.has(tab)) router.navigate(`/(tabs)/(${tab})/${tab}` as never);
		else nav.push(tab);
	};

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const open = (item: SearchItem) => {
		dismiss();
		if (item.target.kind === 'page') openPage(item.target.tab);
		else nav.push(item.target.route.path, item.target.route.params);
	};

	return {
		query,
		setQuery,
		isSearching: trimmed !== '',
		isLoading,
		sections,
		errorMessage: current?.errorMessage,
		failedEnvironmentNames,
		placeholder: searchesResources ? 'Search pages and resources' : 'Search pages',
		open,
		dismiss
	};
}

export type GlobalSearchModel = ReturnType<typeof useGlobalSearch>;
