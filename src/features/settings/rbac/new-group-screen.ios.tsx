import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Button, Form, NavigationStack, Section, Toolbar, ToolbarItem } from '@expo/ui/swift-ui';
import {
	disabled,
	navigationBarTitleDisplayMode,
	navigationTitle
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { FormTextField } from '@/ui/components/form-fields';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { ToastHost } from '@/ui/toast';

import { FormErrorSection } from '../shared/form-error-section';

import { useNewGroup } from './use-new-group';

export function NewGroupScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useNewGroup();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle('New Group'),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section title="Group">
								<FormTextField
									title="Name"
									placeholder="Platform Team"
									text={model.name}
									onChangeText={model.setName}
									autocapitalization="words"
								/>
								<FormTextField
									title="Description"
									placeholder="Optional"
									text={model.description}
									onChangeText={model.setDescription}
									axis="vertical"
									lineLimit={{ min: 2, max: 4 }}
								/>
							</Section>
							<FormErrorSection message={model.errorMessage} />
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label="Create"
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
