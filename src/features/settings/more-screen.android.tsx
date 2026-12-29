import { Stack, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';

import { useClientManager } from '@/stores/client-manager';
import { colors } from '@/theme/colors';
import { MaterialListGroup, MaterialListItem } from '@/ui/material/list';

import { serverSettingsTitle } from './more-groups';
import { TileSection } from './more-parts';
import { AndroidToolbar } from './shared/android-toolbar';
import { useMoreDestinations } from './use-more-destinations';

export function MoreScreen() {
	const router = useRouter();
	const { tileGroups, showsServerSettings, open } = useMoreDestinations();
	const user = useClientManager((s) => s.currentUser);
	const displayName = !user ? 'Account' : user.displayName ? user.displayName : user.username;

	return (
		<>
			<Stack.Screen options={{ title: 'More' }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'search',
						icon: 'magnifyingglass',
						label: 'Search',
						onPress: () => router.push('/(tabs)/(more)/search' as never)
					},
					{
						kind: 'button',
						id: 'whats-new',
						icon: 'sparkles',
						label: "What's New",
						onPress: () => router.push('/whats-new')
					},
					{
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
				<MaterialListGroup>
					<MaterialListItem
						headline={displayName}
						supporting={user?.username ? `@${user.username}` : 'Profile'}
						icon="person.crop.circle"
						onPress={() => router.push('/(tabs)/(more)/profile')}
					/>
					{showsServerSettings ? (
						<MaterialListItem
							headline={serverSettingsTitle}
							icon="server.rack"
							onPress={() => router.push('/(tabs)/(more)/server-settings' as never)}
						/>
					) : null}
				</MaterialListGroup>
				{tileGroups.map((group) => (
					<TileSection key={group.title} group={group} onOpen={open} />
				))}
			</ScrollView>
		</>
	);
}
