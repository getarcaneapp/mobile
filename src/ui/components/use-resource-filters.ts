import { useRef, useState } from 'react';
import type { SearchBarCommands } from 'react-native-screens';

import {
	useEnvironmentFilter,
	useEnvironmentsStore,
	useFilterableEnvironments
} from '@/stores/environments-store';

export type ActiveFilter = { title: string; onPress: () => void };

export function useResourceFilters(allEnvironments: boolean, filters: (ActiveFilter | false)[]) {
	const [searchText, setSearchText] = useState('');
	const searchBar = useRef<SearchBarCommands>(null);
	const environmentFilter = useEnvironmentFilter();
	const environments = useFilterableEnvironments();
	const agents = allEnvironments
		? environments.filter((agent) => environmentFilter.includes(agent.id))
		: [];
	const activeFilters = filters.filter((item) => item !== false);
	if (agents.length > 0) {
		activeFilters.push({
			title: `Agents: ${agents.map((agent) => agent.name ?? agent.id).join(', ')}`,
			onPress: () => useEnvironmentsStore.getState().setEnvironmentFilter([])
		});
	}
	const searching = searchText !== '';
	const clearAction =
		searching || activeFilters.length > 0
			? {
					title: !searching
						? 'Clear Filters'
						: activeFilters.length > 0
							? 'Clear Search and Filters'
							: 'Clear Search',
					onPress: () => {
						if (searching) {
							searchBar.current?.clearText();
							setSearchText('');
						}
						for (const filter of activeFilters) filter.onPress();
					}
				}
			: undefined;
	return {
		searchText,
		setSearchText,
		searchBar,
		environmentFilter,
		activeFilters,
		activeFilterCount: activeFilters.length,
		clearAction
	};
}
