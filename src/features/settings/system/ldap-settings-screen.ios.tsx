import {
	Button,
	ContentUnavailableView,
	Form,
	Label,
	Section,
	Text,
	Toggle
} from '@expo/ui/swift-ui';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { disabled } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import { FormSecureField, FormTextField } from '@/ui/components/form-fields';

import { SettingsSaveBar, SettingsSaveBarSpacer } from '../shared/settings-save-bar';

import type { LdapTextKey } from './ldap-settings-model';
import { useLdapSettings, type LdapSettingsModel } from './use-ldap-settings';

function LdapTextField({
	model,
	field,
	title,
	placeholder,
	url
}: {
	model: LdapSettingsModel;
	field: LdapTextKey;
	title: string;
	placeholder: string;
	url?: boolean;
}) {
	return (
		<FormTextField
			title={title}
			placeholder={placeholder}
			text={model.form[field]}
			onChangeText={(text) => model.update(field, text)}
			disabled={model.isLocked}
			keyboardType={url ? 'url' : undefined}
			autocapitalization="never"
			autocorrectionDisabled
		/>
	);
}

export function LdapSettingsScreen() {
	const model = useLdapSettings();
	const { form, update, isLocked } = model;
	const lockedModifiers = [disabled(isLocked)];

	let content;
	if (model.isLoaded && !model.isSupported) {
		content = (
			<ContentUnavailableView
				title="LDAP Unavailable"
				systemImage="server.rack"
				description="This server doesn't support LDAP."
			/>
		);
	} else {
		content = (
			<FormErrorLayout error={model.formError}>
				<Form>
					<Section
						footer={
							isLocked ? (
								<Label
									title="LDAP is managed by server environment variables and can't be edited here."
									systemImage="lock.fill"
								/>
							) : undefined
						}
						modifiers={lockedModifiers}
					>
						<Toggle
							label="LDAP Enabled"
							isOn={form.ldapEnabled}
							onIsOnChange={(isOn) => update('ldapEnabled', isOn)}
						/>
						{model.canSync ? (
							<Button
								label={model.isSyncing ? 'Syncing…' : 'Sync Now'}
								systemImage="arrow.triangle.2.circlepath"
								onPress={model.syncNow}
								modifiers={[disabled(model.isSyncing)]}
							/>
						) : null}
					</Section>

					<Section title="Connection" modifiers={lockedModifiers}>
						<LdapTextField
							model={model}
							field="ldapUrl"
							title="Server URL"
							placeholder="ldaps://ldap.example.com"
							url
						/>
						<LdapTextField
							model={model}
							field="ldapBindDn"
							title="Bind DN"
							placeholder="cn=arcane,dc=example,dc=com"
						/>
						<FormSecureField
							title="Bind Password"
							placeholder={model.hasStoredBindPassword ? 'Unchanged' : 'Required'}
							text={form.ldapBindPassword}
							onChangeText={(text) => update('ldapBindPassword', text)}
							disabled={isLocked || form.ldapClearBindPassword}
						/>
						{model.hasStoredBindPassword && !isLocked ? (
							<Toggle
								label="Clear Stored Bind Password"
								isOn={form.ldapClearBindPassword}
								onIsOnChange={(isOn) => update('ldapClearBindPassword', isOn)}
							/>
						) : null}
						<LdapTextField
							model={model}
							field="ldapBase"
							title="Base DN"
							placeholder="dc=example,dc=com"
						/>
						<Toggle
							label="Use StartTLS"
							isOn={form.ldapStartTls}
							onIsOnChange={(isOn) => update('ldapStartTls', isOn)}
						/>
						<Toggle
							label="Skip Certificate Verification"
							isOn={form.ldapSkipCertVerify}
							onIsOnChange={(isOn) => update('ldapSkipCertVerify', isOn)}
						/>
					</Section>

					<Section title="Filters" modifiers={lockedModifiers}>
						<LdapTextField
							model={model}
							field="ldapUserSearchFilter"
							title="User Filter"
							placeholder="(objectClass=person)"
						/>
						<LdapTextField
							model={model}
							field="ldapUserGroupSearchFilter"
							title="Group Filter"
							placeholder="(objectClass=groupOfNames)"
						/>
					</Section>

					<Section title="Attributes" modifiers={lockedModifiers}>
						<LdapTextField
							model={model}
							field="ldapAttributeUserUniqueIdentifier"
							title="Unique Identifier"
							placeholder="entryUUID"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeUserUsername"
							title="Username"
							placeholder="uid"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeUserEmail"
							title="Email"
							placeholder="mail"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeUserDisplayName"
							title="Display Name"
							placeholder="cn"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeUserProfilePicture"
							title="Profile Picture"
							placeholder="jpegPhoto"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeGroupMember"
							title="Group Member"
							placeholder="member"
						/>
						<LdapTextField
							model={model}
							field="ldapAttributeGroupName"
							title="Group Name"
							placeholder="cn"
						/>
					</Section>

					<Section
						header={<Text>Sync</Text>}
						footer={<Text>Sync Schedule is a cron expression.</Text>}
						modifiers={lockedModifiers}
					>
						<LdapTextField
							model={model}
							field="ldapSyncInterval"
							title="Sync Schedule"
							placeholder="0 * * * *"
						/>
						<Toggle
							label="Disable Removed Users"
							isOn={form.ldapSoftDeleteUsers}
							onIsOnChange={(isOn) => update('ldapSoftDeleteUsers', isOn)}
						/>
					</Section>

					<SettingsSaveBarSpacer />
				</Form>
			</FormErrorLayout>
		);
	}

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen
				options={{ title: 'LDAP', headerLargeTitleEnabled: false, headerTransparent: false }}
			/>
			<Host style={{ flex: 1 }}>{content}</Host>
			<SettingsSaveBar
				hasChanges={model.hasChanges}
				isSaving={model.isSaving}
				isInteractionDisabled={model.isLoading}
				onSave={model.save}
				onRevert={model.revertChanges}
			/>
		</View>
	);
}
