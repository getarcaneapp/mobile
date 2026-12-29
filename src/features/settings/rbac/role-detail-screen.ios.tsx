import { Host } from '@/ui/host';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import { SaveToolbar } from '../shared/save-toolbar';

import { RoleDetailForm } from './role-detail-form';
import { useRoleDetail } from './use-role-detail';

export function RoleDetailScreen() {
	const model = useRoleDetail('readOnly');
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen
				options={{
					title: model.title,
					headerLargeTitleEnabled: false,
					headerSearchBarOptions: {
						placeholder: 'Search permissions',
						hideWhenScrolling: false,
						onChangeText: (event) => model.setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => model.setSearch('')
					}
				}}
			/>
			{model.isReadOnly ? null : (
				<SaveToolbar
					hasChanges={model.hasChanges}
					isSaving={model.isSaving}
					canSave={model.canSave}
					onSave={model.save}
				>
					{model.hasChanges ? (
						<Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More options">
							<Stack.Toolbar.MenuAction
								icon="arrow.uturn.backward"
								destructive
								disabled={model.isSaving}
								onPress={model.revertChanges}
							>
								Discard Changes
							</Stack.Toolbar.MenuAction>
						</Stack.Toolbar.Menu>
					) : null}
				</SaveToolbar>
			)}
			<Host style={{ flex: 1 }}>
				<RoleDetailForm model={model} />
			</Host>
		</View>
	);
}
