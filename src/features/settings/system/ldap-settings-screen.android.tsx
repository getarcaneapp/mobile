import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormSecureField, FormTextField } from '@/ui/components/form-fields';

import { CenteredMessage, M3Section, SwitchRow, TextButtonRow } from '../shared/android-material';
import { SettingsSaveBar, settingsSaveBarHeight } from '../shared/settings-save-bar';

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

	if (model.isLoaded && !model.isSupported) {
		return (
			<>
				<Stack.Screen options={{ title: 'LDAP' }} />
				<CenteredMessage
					icon="server.rack"
					title="LDAP Unavailable"
					message="This server doesn't support LDAP."
				/>
			</>
		);
	}

	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen options={{ title: 'LDAP' }} />
			<FormErrorLayout error={model.formError}>
				<ScrollView
					contentContainerStyle={{ paddingBottom: settingsSaveBarHeight + 24 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section
						footer={
							isLocked
								? "LDAP is managed by server environment variables and can't be edited here."
								: undefined
						}
					>
						<SwitchRow
							title="LDAP Enabled"
							value={form.ldapEnabled}
							onValueChange={(isOn) => update('ldapEnabled', isOn)}
							disabled={isLocked}
						/>
						{model.canSync ? (
							<TextButtonRow
								title={model.isSyncing ? 'Syncing…' : 'Sync Now'}
								onPress={model.syncNow}
								disabled={model.isSyncing}
							/>
						) : null}
					</M3Section>

					<M3Section title="Connection">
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
							<SwitchRow
								title="Clear Stored Bind Password"
								value={form.ldapClearBindPassword}
								onValueChange={(isOn) => update('ldapClearBindPassword', isOn)}
							/>
						) : null}
						<LdapTextField
							model={model}
							field="ldapBase"
							title="Base DN"
							placeholder="dc=example,dc=com"
						/>
						<SwitchRow
							title="Use StartTLS"
							value={form.ldapStartTls}
							onValueChange={(isOn) => update('ldapStartTls', isOn)}
							disabled={isLocked}
						/>
						<SwitchRow
							title="Skip Certificate Verification"
							value={form.ldapSkipCertVerify}
							onValueChange={(isOn) => update('ldapSkipCertVerify', isOn)}
							disabled={isLocked}
						/>
					</M3Section>

					<M3Section title="Filters">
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
					</M3Section>

					<M3Section title="Attributes">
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
					</M3Section>

					<M3Section title="Sync" footer="Sync Schedule is a cron expression.">
						<LdapTextField
							model={model}
							field="ldapSyncInterval"
							title="Sync Schedule"
							placeholder="0 * * * *"
						/>
						<SwitchRow
							title="Disable Removed Users"
							value={form.ldapSoftDeleteUsers}
							onValueChange={(isOn) => update('ldapSoftDeleteUsers', isOn)}
							disabled={isLocked}
						/>
					</M3Section>
				</ScrollView>
			</FormErrorLayout>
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
