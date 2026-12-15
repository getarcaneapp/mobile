import { Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { AndroidToolbar } from '@/features/settings/shared/android-toolbar';
import { M3Section } from '@/features/settings/shared/android-material';
import type { GitCredentialAuthType } from '@/sdk/models/gitOps/GitCredential';
import { colors, systemColors } from '@/theme/colors';
import {
	FormPicker,
	FormSecureField,
	FormTextField,
	FormValueRow
} from '@/ui/components/form-fields';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { gitCredentialAuthLabel } from './git-credentials-logic';
import { useGitCredentialForm } from './use-git-credential-form';

const plain = { autocapitalization: 'never', autocorrectionDisabled: true } as const;
const authOptions: { label: string; value: GitCredentialAuthType }[] = [
	{ label: 'HTTPS', value: 'http' },
	{ label: 'SSH', value: 'ssh' }
];

export function GitCredentialFormScreen() {
	const model = useGitCredentialForm();
	const { form, update } = model;
	return (
		<>
			<Stack.Screen
				options={{
					title: model.title,
					gestureEnabled: !model.saving,
					headerBackVisible: !model.saving
				}}
			/>
			<AndroidToolbar
				items={[
					model.saving
						? { kind: 'spinner', id: 'save', label: 'Saving...' }
						: {
								kind: 'button',
								id: 'save',
								icon: 'checkmark',
								label: 'Save',
								disabled: model.saveDisabled,
								onPress: model.save
							}
				]}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 48 }}
				keyboardShouldPersistTaps="handled"
				pointerEvents={model.saving ? 'none' : 'auto'}
			>
				<M3Section>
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
							<FormValueRow title="Authentication" value={gitCredentialAuthLabel(form.authType)} />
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
				</M3Section>
				{form.authType === 'http' ? (
					<M3Section>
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
					</M3Section>
				) : (
					<M3Section>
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
					</M3Section>
				)}
				{model.errorMessage !== undefined ? (
					<M3Section>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}>
							<Icon name="exclamationmark.triangle" size={20} color={systemColors.red} />
							<Text style={[m3Type.bodyLarge, { color: systemColors.red, flex: 1 }]}>
								{model.errorMessage}
							</Text>
						</View>
					</M3Section>
				) : null}
			</ScrollView>
		</>
	);
}
