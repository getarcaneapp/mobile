import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { AppTabIDs, type AppTab } from '@/core/app-tab';
import { useClientManager } from '@/stores/client-manager';
import { resolveTabs, useNavTabsStore } from '@/stores/nav-tabs-store';

import {
	destinationGroups,
	filterMoreGroups,
	hasServerSettings,
	moreTileGroups,
	serverSettingsGroups
} from './more-groups';

export type { MoreDestinationGroup } from './more-groups';

function useDestinationAccess() {
	const router = useRouter();
	const canAccess = useClientManager((s) => s.canAccess);
	const accessGeneration = useClientManager((s) => s.accessGeneration);
	const pinned = useNavTabsStore((s) => s.pinnedTabs);

	const available = useMemo(() => {
		void accessGeneration;
		return new Set<AppTab>(AppTabIDs.filter(canAccess));
	}, [canAccess, accessGeneration]);
	const visibleTabs = useMemo(
		() => new Set<AppTab>(resolveTabs(pinned, available)),
		[pinned, available]
	);

	const open = (tab: AppTab) => {
		if (!available.has(tab)) return;
		if (visibleTabs.has(tab)) {
			router.navigate(`/(tabs)/(${tab})/${tab}` as never);
		} else {
			router.push(`/(tabs)/(more)/${tab}` as never);
		}
	};

	return { available, visibleTabs, open };
}

export function useMoreDestinations(search = '') {
	const { available, visibleTabs, open } = useDestinationAccess();
	const isSearching = search.trim() !== '';
	const tileGroups = useMemo(
		() => (isSearching ? [] : moreTileGroups(available, visibleTabs)),
		[isSearching, available, visibleTabs]
	);
	const searchResults = useMemo(
		() => (isSearching ? filterMoreGroups(destinationGroups, available, search) : []),
		[isSearching, search, available]
	);
	const showsServerSettings = useMemo(() => hasServerSettings(available), [available]);

	return { available, tileGroups, searchResults, showsServerSettings, visibleTabs, open };
}

export function useServerSettingsDestinations() {
	const { available, visibleTabs, open } = useDestinationAccess();
	const groups = useMemo(() => filterMoreGroups(serverSettingsGroups, available, ''), [available]);
	return { groups, visibleTabs, open };
}
