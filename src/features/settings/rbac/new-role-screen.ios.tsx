import { Host } from '@/ui/host';
import { Button, NavigationStack, Toolbar, ToolbarItem, useNativeState } from '@expo/ui/swift-ui';
import {
	navigationBarTitleDisplayMode,
	navigationTitle,
	searchable
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { ToastHost } from '@/ui/toast';

import { SaveToolbarItem } from '../shared/save-toolbar';

import { RoleDetailForm } from './role-detail-form';
import { useRoleDetail } from './use-role-detail';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export function NewRoleScreen() {
	const model = useRoleDetail('create');
	const searchText = useNativeState('');
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<RoleDetailForm
							model={model}
							modifiers={[
								...sheetGlassModifiers(),
								searchable(searchText, {
									placement: 'navigationBarDrawer',
									prompt: 'Search permissions',
									onChange: model.setSearch
								}),
								navigationTitle(model.title),
								navigationBarTitleDisplayMode('inline')
							]}
						/>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<SaveToolbarItem
								title="Create"
								hasChanges={model.hasChanges}
								isSaving={model.isSaving}
								canSave={model.canSave}
								onSave={model.save}
							/>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
