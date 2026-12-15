import { Stack } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import { iconColor } from '@/core/app-tab';
import { colors, systemColors } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { VirtualizedSectionedList } from '@/ui/components/virtualized-sectioned-list';
import { MaterialListItem } from '@/ui/material/list';

import { useGlobalSearch, type GlobalSearchModel } from './use-global-search';

function StatusHeader({ model }: { model: GlobalSearchModel }) {
	if (!model.isLoading && model.errorMessage === undefined) return null;
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
			{model.isLoading ? <ActivityIndicator color={m3.primary as string} /> : null}
			<Text
				style={[
					m3Type.bodyMedium,
					{ flex: 1, color: model.isLoading ? colors.secondaryLabel : systemColors.red }
				]}
			>
				{model.isLoading ? 'Searching…' : model.errorMessage}
			</Text>
		</View>
	);
}

function FailedFooter({ names }: { names: string[] }) {
	if (names.length === 0) return null;
	return (
		<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel, padding: 16 }]}>
			{`Unavailable: ${names.join(', ')}`}
		</Text>
	);
}

export function SearchScreen() {
	const model = useGlobalSearch();
	const empty = model.sections.length === 0;

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Search',
					headerSearchBarOptions: {
						placeholder: model.placeholder,
						autoFocus: true,
						autoCapitalize: 'none',
						onChangeText: (event) => model.setQuery(event.nativeEvent.text),
						onClose: () => model.setQuery('')
					}
				}}
			/>
			{!model.isSearching && empty ? (
				<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
					<UnavailableView title="Search" systemImage="magnifyingglass" />
				</View>
			) : empty && !model.isLoading && model.errorMessage === undefined ? (
				<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
					<UnavailableView
						title={`No results for “${model.query.trim()}”`}
						systemImage="magnifyingglass"
						description="Check the spelling or try a new search."
					/>
				</View>
			) : (
				<VirtualizedSectionedList
					sections={model.sections}
					header={<StatusHeader model={model} />}
					footer={<FailedFooter names={model.failedEnvironmentNames} />}
					renderRow={(item) => (
						<MaterialListItem
							headline={item.title}
							supporting={item.subtitle}
							icon={item.symbol}
							iconColor={systemColors[iconColor(item.tab)]}
							onPress={() => model.open(item)}
						/>
					)}
				/>
			)}
		</>
	);
}
