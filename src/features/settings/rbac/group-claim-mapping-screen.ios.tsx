import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import {
	Button,
	Form,
	NavigationStack,
	Section,
	Text,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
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

import { useGroupClaimMapping } from './use-group-claim-mapping';

export function GroupClaimMappingScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useGroupClaimMapping();
	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle('Claim Mapping'),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section
								header={<Text>Group Claim</Text>}
								footer={
									<Text>
										Users whose OIDC or LDAP groups include this value join the group at sign-in.
									</Text>
								}
							>
								<FormTextField
									title="Claim Value"
									placeholder="platform-eng"
									text={model.claimValue}
									onChangeText={model.setClaimValue}
									autocapitalization="never"
									autocorrectionDisabled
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
