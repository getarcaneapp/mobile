import { Stack } from 'expo-router';
import { Pressable, View } from 'react-native';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { Icon } from '@/ui/Icon';

import {
	environmentStatusLabel,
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

	if (onSelect) {
		const quick = quickSwitchEnvironments(environments, activeEnvironmentID, recentEnvironmentIDs);
		return (
			<AppToolbar placement={placement}>
				<Stack.Toolbar.Menu
					icon="server.rack"
					separateBackground
					accessibilityLabel={`Switch Agent, ${currentName}`}
					accessibilityHint="Switches the active agent or opens the full agent list"
				>
					<Stack.Toolbar.Menu inline title="Agents">
						{quick.items.map((environment) => (
							<Stack.Toolbar.MenuAction
								key={environment.id}
								isOn={environment.id === activeEnvironmentID}
								subtitle={environmentStatusLabel(environment.status)}
								onPress={() => onSelect(environment)}
							>
								{environment.displayName}
							</Stack.Toolbar.MenuAction>
						))}
					</Stack.Toolbar.Menu>
					<Stack.Toolbar.MenuAction icon="magnifyingglass" onPress={onPress}>
						Choose Agent…
					</Stack.Toolbar.MenuAction>
				</Stack.Toolbar.Menu>
			</AppToolbar>
		);
	}

	const dot = environmentStatusTint(active?.status) ?? colors.secondaryLabel;

	return (
		<AppToolbar placement={placement}>
			<Stack.Toolbar.View>
				<Pressable
					onPress={onPress}
					accessibilityRole="button"
					accessibilityLabel="Switch Agent"
					accessibilityValue={{ text: currentName }}
					accessibilityHint="Shows all available agents"
					hitSlop={10}
				>
					<View>
						<Icon name="server.rack" size={20} color={accent} />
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
				</Pressable>
			</Stack.Toolbar.View>
		</AppToolbar>
	);
}
