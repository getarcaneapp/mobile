import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import {
	Button,
	Form,
	Label,
	NavigationStack,
	Section,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
import {
	disabled,
	foregroundStyle,
	navigationBarTitleDisplayMode,
	navigationTitle
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import type { GitCredentialAuthType } from '@/sdk/models/gitOps/GitCredential';
import { systemColors } from '@/theme/colors';
import {
	FormPicker,
	FormSecureField,
	FormTextField,
	FormValueRow
} from '@/ui/components/form-fields';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { ToastHost } from '@/ui/toast';

import { gitCredentialAuthLabel } from './git-credentials-logic';
import { useGitCredentialForm } from './use-git-credential-form';

const plain = { autocapitalization: 'never', autocorrectionDisabled: true } as const;
const authOptions: { label: string; value: GitCredentialAuthType }[] = [
	{ label: 'HTTPS', value: 'http' },
	{ label: 'SSH', value: 'ssh' }
];

export function GitCredentialFormScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useGitCredentialForm();
	const { form, update } = model;
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ gestureEnabled: !model.saving }} />
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								disabled(model.saving),
								navigationTitle(model.title),
								navigationBarTitleDisplayMode('inline')
							]}
						>
							<Section>
								<FormTextField
									title="Name"
									placeholder="Required"
									text={form.name}
									onChangeText={(name) => update({ name })}
									{...plain}
								/>
								{model.isEditing ? (
									<>
										<FormValueRow title="Host" value={form.host} />
										<FormValueRow
											title="Authentication"
											value={gitCredentialAuthLabel(form.authType)}
										/>
									</>
								) : (
									<>
										<FormTextField
											title="Host"
											placeholder="github.com"
											text={form.host}
											onChangeText={(host) => update({ host })}
											keyboardType="url"
											{...plain}
										/>
										<FormPicker
											title="Authentication"
											selection={form.authType}
											onSelectionChange={(authType) => update({ authType })}
											options={authOptions}
										/>
									</>
								)}
							</Section>
							{form.authType === 'http' ? (
								<Section>
									<FormTextField
										title="Username"
										placeholder={model.optionalPlaceholder}
										text={form.username}
										onChangeText={(username) => update({ username })}
										{...plain}
									/>
									<FormSecureField
										title="Token"
										placeholder={model.secretPlaceholder}
										text={form.token}
										onChangeText={(token) => update({ token })}
									/>
								</Section>
							) : (
								<Section>
									<FormTextField
										title="SSH Key"
										placeholder={model.secretPlaceholder}
										text={form.sshKey}
										onChangeText={(sshKey) => update({ sshKey })}
										axis="vertical"
										lineLimit={{ min: 5, max: 12 }}
										monospaced
										{...plain}
									/>
									<FormSecureField
										title="Passphrase"
										placeholder={model.optionalPlaceholder}
										text={form.sshKeyPassphrase}
										onChangeText={(sshKeyPassphrase) => update({ sshKeyPassphrase })}
									/>
								</Section>
							)}
							{model.errorMessage !== undefined ? (
								<Section>
									<Label
										title={model.errorMessage}
										systemImage="exclamationmark.triangle"
										modifiers={[foregroundStyle(systemColors.red)]}
									/>
								</Section>
							) : null}
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label={model.saving ? 'Saving...' : 'Save'}
									onPress={model.save}
									modifiers={[disabled(model.saveDisabled), ...toolbarSymbol]}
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
