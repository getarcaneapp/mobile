import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Button, Form, NavigationStack, Section, Toolbar, ToolbarItem } from '@expo/ui/swift-ui';
import {
	disabled,
	navigationBarTitleDisplayMode,
	navigationTitle
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { ToastHost } from '@/ui/toast';

import { ResourceScopeSection, RolePicker, ScopeSection } from './scope-pickers';
import { useAddRoleAssignment } from './use-add-role-assignment';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

export function AddRoleAssignmentScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useAddRoleAssignment();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<FormErrorLayout error={model.formError}>
							<Form
								modifiers={[
									...sheetGlassModifiers(),
									navigationTitle('Add Assignment'),
									navigationBarTitleDisplayMode('inline')
								]}
							>
								<Section title="Role">
									<RolePicker
										roles={model.availableRoles}
										selection={model.selectedRoleId}
										onSelectionChange={model.setSelectedRoleId}
									/>
								</Section>
								<ScopeSection
									scope={model.scope}
									onScopeChange={model.setScope}
									environments={model.availableEnvironments}
									environmentId={model.selectedEnvironmentId}
									onEnvironmentChange={model.setSelectedEnvironmentId}
									globalFooter="Global assignments apply across every agent."
									environmentFooter="Agent assignments only apply inside the selected agent."
								/>
								<ResourceScopeSection model={model} />
							</Form>
						</FormErrorLayout>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label="Add"
									onPress={model.save}
									modifiers={[disabled(!model.canSave), ...toolbarSymbol]}
								/>
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
