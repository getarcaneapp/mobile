import { MenuView } from '@react-native-menu/menu';
import { Stack } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { Icon } from '@/ui/Icon';

import {
	quickSwitchEnvironments,
	selectableEnvironments,
	type EnvironmentSwitcherButtonProps
} from './environment-context.types';
import { environmentStatusTint } from './resource-status';

export function EnvironmentSwitcherToolbarButton({
	environments,
	activeEnvironmentID,
	activeEnvironmentName,
	allEnvironmentsPreview,
	recentEnvironmentIDs,
	onSelect,
	onPress,
	placement = 'right'
}: EnvironmentSwitcherButtonProps) {
	const accent = useAccentColor();
	const selectable = selectableEnvironments(environments, activeEnvironmentID);
	if (allEnvironmentsPreview || selectable.length <= 1) return null;
	const active = selectable.find((e) => e.id === activeEnvironmentID);
	const currentName = active?.displayName ?? activeEnvironmentName;
	const dot = environmentStatusTint(active?.status) ?? colors.secondaryLabel;

	const icon = (
		<View style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
			<View>
				<Icon name="server.rack" size={22} color={accent} />
				<View
					style={{
						position: 'absolute',
						right: -2.75,
						bottom: -2.75,
						width: 8.5,
						height: 8.5,
						borderRadius: 4.25,
						borderWidth: 1.5,
						borderColor: colors.systemBackground,
						backgroundColor: dot
					}}
				/>
			</View>
		</View>
	);

	if (onSelect) {
		const quick = quickSwitchEnvironments(environments, activeEnvironmentID, recentEnvironmentIDs);
		return (
			<AppToolbar placement={placement}>
				<Stack.Toolbar.View>
					<MenuView
						shouldOpenOnLongPress={false}
						title="Switch Agent"
						actions={[
							...quick.items.map((environment) => ({
								id: `env:${environment.id}`,
								title: environment.displayName,
								image: environment.id === activeEnvironmentID ? 'menu_check' : undefined
							})),
							{
								id: 'picker',
								title: 'Choose Agent…'
							}
						]}
						onPressAction={({ nativeEvent }) => {
							if (nativeEvent.event === 'picker') {
								onPress();
								return;
							}
							const id = nativeEvent.event.startsWith('env:') ? nativeEvent.event.slice(4) : '';
							const selected = quick.items.find((environment) => environment.id === id);
							if (selected) onSelect(selected);
						}}
					>
						<View
							accessible
							focusable
							accessibilityRole="button"
							accessibilityLabel="Switch Agent"
							accessibilityValue={{ text: currentName }}
							accessibilityHint="Switches the active agent or opens the full agent list"
						>
							{icon}
						</View>
					</MenuView>
				</Stack.Toolbar.View>
			</AppToolbar>
		);
	}

	return (
		<AppToolbar placement={placement}>
			<Stack.Toolbar.View>
				<Pressable
					onPress={onPress}
					accessibilityRole="button"
					accessibilityLabel="Switch Agent"
					accessibilityValue={{ text: currentName }}
					accessibilityHint="Shows all available agents"
					android_ripple={{ color: colors.separator as string, borderless: true, radius: 20 }}
				>
					{icon}
				</Pressable>
			</Stack.Toolbar.View>
		</AppToolbar>
	);
}
