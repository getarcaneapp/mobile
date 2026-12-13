import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { Keys, useStoredBool } from '@/core/storage';
import { useClientManager } from '@/stores/client-manager';
import { colors } from '@/theme/colors';
import { EnvironmentFilterSection } from '@/ui/components/environment-label';

import {
	ContainerListSorts,
	ContainerStateFilters,
	ResourceUpdateFilters
} from './container-model';
import {
	useContainersFilter,
	useContainersFilterStore,
	type ContainersFilterState
} from './containers-filter-store';
import { AndroidToolbar } from './android-toolbar';
import { M3Section, M3TextField, RadioGroup, SwitchRow } from './android-material';

export function ContainersFilterScreen() {
	const router = useRouter();
	const { key = '' } = useLocalSearchParams<{ key?: string }>();
	const filter = useContainersFilter(key);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const [showsHostnames, setShowsHostnames] = useStoredBool(Keys.showSwarmTaskHostnames, false);
	const update = (patch: Partial<ContainersFilterState>) =>
		useContainersFilterStore.getState().update(key, patch);

	return (
		<>
			<Stack.Screen options={{ title: 'Filter' }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'done',
						icon: 'checkmark',
						label: 'Done',
						onPress: () => router.back()
					}
				]}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 32 }}
				keyboardShouldPersistTaps="handled"
			>
				<M3Section title="Sort">
					<RadioGroup
						options={ContainerListSorts.map((option) => ({
							value: option.id,
							title: option.title,
							icon: option.systemImage
						}))}
						selection={filter.sort}
						onSelect={(sort) => update({ sort })}
					/>
				</M3Section>
				<EnvironmentFilterSection
					environments={filter.environments}
					selection={filter.environmentFilter}
					onSelectionChange={(id) => update({ environmentFilter: id })}
				/>
				<M3Section title="State">
					<RadioGroup
						options={ContainerStateFilters.map((value) => ({ value, title: value }))}
						selection={filter.stateFilter}
						onSelect={(stateFilter) => update({ stateFilter })}
					/>
				</M3Section>
				<M3Section title="Updates">
					<RadioGroup
						options={ResourceUpdateFilters.map((option) => ({
							value: option.id,
							title: option.title
						}))}
						selection={filter.updateFilter}
						onSelect={(updateFilter) => update({ updateFilter })}
					/>
				</M3Section>
				<M3Section title="Visibility">
					<SwitchRow
						title="Show hidden"
						value={filter.showHidden}
						onValueChange={(showHidden) => update({ showHidden })}
					/>
					<M3TextField
						label="Label (key or key=value)"
						value={filter.labelFilter}
						onChangeText={(labelFilter) => update({ labelFilter })}
					/>
				</M3Section>
				{isV3 ? (
					<M3Section title="Display" footer="Search and sort use Docker names.">
						<SwitchRow
							title="Show Swarm task hostnames"
							value={showsHostnames}
							onValueChange={setShowsHostnames}
						/>
					</M3Section>
				) : null}
			</ScrollView>
		</>
	);
}
