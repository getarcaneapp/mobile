import { Button, HStack, List, Section, Spacer, Text } from '@expo/ui/swift-ui';
import {
	accessibilityHint,
	buttonStyle,
	contentShape,
	foregroundStyle,
	frame,
	listSectionSpacing,
	listStyle,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useRouter } from 'expo-router';

import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { Image } from '@/ui/components/swiftui-image';
import { Host } from '@/ui/host';
import { DisclosureChevron } from '@/ui/settings-row';

import { serverSettingsTitle } from './more-groups';
import { TileSection } from './more-parts';
import { UserAccountLabel } from './user-account-label';
import { useMoreDestinations } from './use-more-destinations';

export function MoreScreen() {
	const router = useRouter();
	const { available, tileGroups, showsServerSettings, open } = useMoreDestinations();

	return (
		<>
			<Stack.Screen options={{ title: 'More' }} />
			<AppToolbar placement="left">
				<AppToolbar.Button
					icon="sparkles"
					accessibilityLabel="What's New"
					onPress={() => router.push('/whats-new')}
				/>
			</AppToolbar>
			<AppToolbar placement="right">
				<AppToolbar.Button
					icon="gearshape"
					accessibilityLabel="App Settings"
					onPress={() => router.push('/(tabs)/(more)/app-settings')}
				/>
			</AppToolbar>
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped'), listSectionSpacing(20)]}>
					<Section>
						<Button
							onPress={() => router.push('/(tabs)/(more)/search' as never)}
							modifiers={[buttonStyle('plain')]}
						>
							<HStack
								spacing={8}
								modifiers={[
									frame({ maxWidth: Infinity, alignment: 'leading' }),
									contentShape(shapes.rectangle()),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' })
								]}
							>
								<Image systemName="magnifyingglass" />
								<Text>
									{available.has('search')
										? 'Search pages, settings and resources'
										: 'Search pages and settings'}
								</Text>
							</HStack>
						</Button>
					</Section>
					<Section>
						<Button
							onPress={() => router.push('/(tabs)/(more)/profile')}
							modifiers={[buttonStyle('plain'), accessibilityHint('Opens profile')]}
						>
							<HStack modifiers={[contentShape(shapes.rectangle())]}>
								<UserAccountLabel />
								<Spacer />
								<DisclosureChevron />
							</HStack>
						</Button>
						{showsServerSettings ? (
							<Button
								onPress={() => router.push('/(tabs)/(more)/server-settings' as never)}
								modifiers={[buttonStyle('plain')]}
							>
								<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
									<Image
										systemName="server.rack"
										modifiers={[foregroundStyle(systemColors.gray), frame({ width: 36 })]}
									/>
									<Text>{serverSettingsTitle}</Text>
									<Spacer />
									<DisclosureChevron />
								</HStack>
							</Button>
						) : null}
					</Section>
					{tileGroups.map((group) => (
						<TileSection key={group.title} group={group} onOpen={open} />
					))}
				</List>
			</Host>
		</>
	);
}
