import {
	Button,
	ContentUnavailableView,
	HStack,
	List,
	ProgressView,
	Section,
	Spacer,
	Text,
	ZStack
} from '@expo/ui/swift-ui';
import {
	buttonStyle,
	contentShape,
	foregroundStyle,
	frame,
	listStyle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useEffect, useRef } from 'react';
import type { SearchBarCommands } from 'react-native-screens';

import { iconColor } from '@/core/app-tab';
import { AppToolbar } from '@/ui/app-toolbar';
import { systemColors } from '@/theme/colors';
import { StableSectionedList } from '@/ui/components/stable-sectioned-list';
import { Host } from '@/ui/host';
import { DisclosureChevron, SettingsRow } from '@/ui/settings-row';

import type { SearchItem } from './search-resources';
import { useGlobalSearch } from './use-global-search';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function ResultRow({ item, onPress }: { item: SearchItem; onPress: () => void }) {
	return (
		<Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
			<HStack
				modifiers={[
					frame({ maxWidth: Infinity, alignment: 'leading' }),
					contentShape(shapes.rectangle())
				]}
			>
				<SettingsRow
					title={item.title}
					subtitle={item.subtitle}
					systemImage={item.symbol}
					color={systemColors[iconColor(item.tab)]}
				/>
				<Spacer />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

export function SearchScreen() {
	const model = useGlobalSearch();
	const navigation = useNavigation<NativeStackNavigationProp<{ search: undefined }>>();
	const searchBar = useRef<SearchBarCommands>(null);

	useEffect(
		() =>
			navigation.addListener('transitionEnd', ({ data }) => {
				if (!data.closing) searchBar.current?.focus();
			}),
		[navigation]
	);

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Search',
					headerSearchBarOptions: {
						ref: searchBar,
						placeholder: model.placeholder,
						placement: 'stacked',
						hideWhenScrolling: false,
						autoCapitalize: 'none',
						onChangeText: (event) => model.setQuery(event.nativeEvent.text),
						onCancelButtonPress: () => model.setQuery('')
					}
				}}
			/>
			<AppToolbar placement="right">
				<Stack.Toolbar.Button onPress={model.dismiss}>Done</Stack.Toolbar.Button>
			</AppToolbar>
			<Host style={{ flex: 1 }}>
				<ZStack>
					<List modifiers={[listStyle('insetGrouped')]}>
						{model.isLoading ? (
							<Section>
								<HStack spacing={8}>
									<ProgressView />
									<Text modifiers={[foregroundStyle(secondary)]}>Searching…</Text>
								</HStack>
							</Section>
						) : null}
						{model.errorMessage !== undefined ? (
							<Section>
								<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
							</Section>
						) : null}
						<StableSectionedList
							sections={model.sections}
							estimatedItemSize={56}
							renderRow={(item) => <ResultRow item={item} onPress={() => model.open(item)} />}
						/>
						{model.failedEnvironmentNames.length > 0 ? (
							<Section>
								<Text modifiers={[foregroundStyle(secondary)]}>
									{`Unavailable: ${model.failedEnvironmentNames.join(', ')}`}
								</Text>
							</Section>
						) : null}
					</List>
					{model.showNoResults ? (
						<ContentUnavailableView
							title={`No Results for “${model.query.trim()}”`}
							systemImage="magnifyingglass"
							description="Check the spelling or try a new search."
						/>
					) : null}
				</ZStack>
			</Host>
		</>
	);
}
