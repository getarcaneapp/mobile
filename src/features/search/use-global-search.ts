import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';

import type { AppTab } from '@/core/app-tab';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { useDebounced } from '@/features/containers/hooks';
import { useTabRouter } from '@/features/networks/tab-routes';
import { useMoreDestinations } from '@/features/settings/use-more-destinations';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ResourceSearchResponse } from '@/sdk/models/search/ResourceSearch';
import { useClientManager } from '@/stores/client-manager';
import { environmentDisplayName, useEnvironmentsStore } from '@/stores/environments-store';

import {
	initialSections,
	localSections,
	recentItems,
	rememberResult,
	type SearchHistory
} from './search-destinations';
import {
	groupResults,
	searchableResourceTypes,
	type SearchItem,
	type SearchSection
} from './search-resources';

export const searchDebounceMs = 300;
export const resultsPerType = 8;

const useSearchHistory = create<SearchHistory>(() => ({ scope: '', items: [] }));

function searchScope(state: ReturnType<typeof useClientManager.getState>) {
	return `${state.cacheSessionIdentity}:${state.accessGeneration}:${state.activeEnvironmentID}`;
}

type ResourceState = {
	scope: string;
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
		if (signal.aborted) return { kind: 'cancelled' };
		const catalogError = useEnvironmentsStore.getState().catalogError(true);
		if (catalogError !== undefined) return { kind: 'failed', errorMessage: catalogError };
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
	const scope = useClientManager(searchScope);
	const session = useClientManager((s) => s.cacheSessionIdentity);
	const [input, setInput] = useState({ session, text: '' });
	const query = input.session === session ? input.text : '';
	const setQuery = (text: string) => setInput({ session, text });
	const trimmed = query.trim();
	const debounced = useDebounced(trimmed, searchDebounceMs);
	const { searchResults, visibleTabs, available, showsServerSettings } =
		useMoreDestinations(trimmed);
	const editsDashboard = useClientManager((s) => s.refreshedDashboardPreview);
	const recent = useSearchHistory((s) => recentItems(s, scope));
	const client = useClientManager((s) => s.client);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const environments = useEnvironmentsStore((s) => s.environments);
	const [unsupportedClient, setUnsupportedClient] = useState<ArcaneClient>();
	const [state, setState] = useState<ResourceState>();

	const unsupported = client !== undefined && unsupportedClient === client;
	const types = useMemo(
		() => (available.has('search') ? searchableResourceTypes(available) : []),
		[available]
	);
	const typesKey = types.join(',');
	const searchesResources = !!client && !unsupported && types.length > 0;

	useEffect(() => {
		if (
			!client ||
			debounced === '' ||
			trimmed !== debounced ||
			typesKey === '' ||
			unsupportedClient === client
		)
			return;
		const controller = new AbortController();
		void searchResources(
			client,
			debounced,
			typesKey.split(','),
			activeEnvironmentID,
			controller.signal
		).then((outcome) => {
			if (controller.signal.aborted) return;
			if (outcome.kind === 'loaded')
				setState({ scope, query: debounced, response: outcome.response });
			else if (outcome.kind === 'failed')
				setState({ scope, query: debounced, errorMessage: outcome.errorMessage });
			else if (outcome.kind === 'unsupported') setUnsupportedClient(client);
		});
		return () => controller.abort();
	}, [client, debounced, trimmed, typesKey, activeEnvironmentID, unsupportedClient, scope]);

	const current =
		searchesResources && trimmed !== '' && state?.scope === scope && state.query === trimmed
			? state
			: undefined;
	const isLoading = searchesResources && trimmed !== '' && !current;

	const response = current?.response;
	const resourceSections = useMemo(() => {
		if (!response) return [];
		const names = new Map(environments.map((e) => [e.id, environmentDisplayName(e)]));
		return groupResults(response.results, available, (id) => names.get(id));
	}, [response, environments, available]);

	const sections = useMemo((): SearchSection[] => {
		if (!trimmed) return initialSections(recent, available);
		return [
			...localSections(trimmed, searchResults, visibleTabs, {
				serverSettings: showsServerSettings,
				editDashboard: editsDashboard && available.has('dashboard')
			}),
			...resourceSections
		];
	}, [
		trimmed,
		recent,
		available,
		searchResults,
		visibleTabs,
		showsServerSettings,
		editsDashboard,
		resourceSections
	]);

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
		if (scope !== searchScope(useClientManager.getState())) return;
		useSearchHistory.setState((previous) => rememberResult(previous, scope, item));
		dismiss();
		if (item.target.kind === 'page') openPage(item.target.tab);
		else nav.push(item.target.route.path, item.target.route.params);
	};

	return {
		query,
		setQuery,
		showNoResults:
			trimmed !== '' && !sections.length && !isLoading && current?.errorMessage === undefined,
		isLoading,
		sections,
		errorMessage: current?.errorMessage,
		failedEnvironmentNames,
		placeholder: searchesResources ? 'Pages, settings, resources' : 'Pages and settings',
		open,
		dismiss
	};
}

export type GlobalSearchModel = ReturnType<typeof useGlobalSearch>;
