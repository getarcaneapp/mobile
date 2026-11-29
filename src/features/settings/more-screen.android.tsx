import { Stack, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { useClientManager } from '@/stores/client-manager';
import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup, MaterialListItem } from '@/ui/material/list';

import { serverSettingsTitle } from './more-groups';
import { DestinationRowGroup, TileSection } from './more-parts';
import { AndroidToolbar } from './shared/android-toolbar';
import { useMoreDestinations } from './use-more-destinations';

export function MoreScreen() {
	const router = useRouter();
	const [search, setSearch] = useState('');
	const { isSearching, tileGroups, searchResults, hasServerSettings, visibleTabs, open } =
		useMoreDestinations(search);
	const user = useClientManager((s) => s.currentUser);
	const displayName = !user ? 'Account' : user.displayName ? user.displayName : user.username;

	return (
		<>
			<Stack.Screen
				options={{
					title: 'More',
					headerSearchBarOptions: {
						placeholder: 'Search pages and settings',
						onChangeText: (event) => setSearch(event.nativeEvent.text),
						onClose: () => setSearch('')
					}
				}}
			/>
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'whats-new',
						icon: 'sparkles',
						label: "What's New",
						onPress: () => router.push('/whats-new')
					},
					hasServerSettings
						? {
								kind: 'menu',
								id: 'settings',
								icon: 'gearshape',
								label: 'Settings',
								items: [
									{
										id: 'app-settings',
										title: 'App Settings',
										onPress: () => router.push('/(tabs)/(more)/app-settings')
									},
									{
										id: 'server-settings',
										title: serverSettingsTitle,
										onPress: () => router.push('/(tabs)/(more)/server-settings' as never)
									}
								]
							}
						: {
								kind: 'button',
								id: 'app-settings',
								icon: 'gearshape',
								label: 'App Settings',
								onPress: () => router.push('/(tabs)/(more)/app-settings')
							}
				]}
			/>
			<ScrollView
				contentInsetAdjustmentBehavior="automatic"
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingVertical: 12 }}
				keyboardShouldPersistTaps="handled"
			>
				{isSearching ? (
					searchResults.length === 0 ? (
						<View style={{ alignItems: 'center', padding: 48, gap: 8 }}>
							<Icon name="magnifyingglass" size={40} color={colors.secondaryLabel} />
							<Text
								style={{ fontSize: 20, color: colors.label }}
							>{`No results for “${search}”`}</Text>
							<Text style={{ color: colors.secondaryLabel }}>
								Check the spelling or try a new search.
							</Text>
						</View>
					) : (
						searchResults.map((group) => (
							<DestinationRowGroup
								key={group.title}
								group={group}
								visibleTabs={visibleTabs}
								onOpen={open}
							/>
						))
					)
				) : (
					<>
						<MaterialListGroup>
							<MaterialListItem
								headline={displayName}
								supporting={user?.username ? `@${user.username}` : 'Profile'}
								icon="person.crop.circle"
								onPress={() => router.push('/(tabs)/(more)/profile')}
							/>
						</MaterialListGroup>
						{tileGroups.map((group) => (
							<TileSection key={group.title} group={group} onOpen={open} />
						))}
					</>
				)}
			</ScrollView>
		</>
	);
}
