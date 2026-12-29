import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import {
	FormNumberField,
	FormPicker,
	FormSecureField,
	FormTextField
} from '@/ui/components/form-fields';
import { Icon } from '@/ui/Icon';
import { MaterialListItem } from '@/ui/material/list';

import { M3Section, SwitchRow } from '../shared/android-material';
import { SettingsSaveBar, settingsSaveBarHeight } from '../shared/settings-save-bar';
import {
	AuthenticationSettingsValidation,
	passwordPolicyOptions,
	useAuthenticationSettings
} from './use-authentication-settings';

export function AuthenticationDestination() {
	const model = useAuthenticationSettings();
	const { form, update, oidcEnvForced } = model;
	const { lowerBound, upperBound } = AuthenticationSettingsValidation.sessionTimeoutMinutes;
	const passwordLength = AuthenticationSettingsValidation.passwordMinLength;

	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen options={{ title: 'Authentication' }} />
			<FormErrorLayout error={model.formError}>
				<ScrollView
					contentContainerStyle={{ paddingBottom: settingsSaveBarHeight + 24 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section
						title="Local Authentication"
						footer={
							form.granularPasswordPolicy
								? 'Session length in minutes (15–525600). Minimum length is 8–128 characters.'
								: 'Session length in minutes (15–525600). Stronger policies require more complex local passwords.'
						}
					>
						<SwitchRow
							title="Local Auth Enabled"
							value={form.authLocalEnabled}
							onValueChange={(isOn) => update('authLocalEnabled', isOn)}
						/>
						<FormNumberField
							title="Session Timeout (minutes)"
							placeholder="1440"
							text={form.authSessionTimeout}
							onChangeText={(text) => update('authSessionTimeout', text)}
							minValue={lowerBound}
							maxValue={upperBound}
						/>
						{form.granularPasswordPolicy ? (
							<>
								<FormNumberField
									title="Minimum Length"
									placeholder="12"
									text={form.authPasswordMinLength}
									onChangeText={(text) => update('authPasswordMinLength', text)}
									minValue={passwordLength.lowerBound}
									maxValue={passwordLength.upperBound}
								/>
								<SwitchRow
									title="Require Uppercase Letter"
									value={form.authPasswordRequireUppercase}
									onValueChange={(isOn) => update('authPasswordRequireUppercase', isOn)}
								/>
								<SwitchRow
									title="Require Lowercase Letter"
									value={form.authPasswordRequireLowercase}
									onValueChange={(isOn) => update('authPasswordRequireLowercase', isOn)}
								/>
								<SwitchRow
									title="Require Number"
									value={form.authPasswordRequireNumber}
									onValueChange={(isOn) => update('authPasswordRequireNumber', isOn)}
								/>
								<SwitchRow
									title="Require Symbol"
									value={form.authPasswordRequireSymbol}
									onValueChange={(isOn) => update('authPasswordRequireSymbol', isOn)}
								/>
							</>
						) : (
							<FormPicker
								title="Password Policy"
								selection={form.authPasswordPolicy}
								onSelectionChange={(value) => update('authPasswordPolicy', value)}
								options={passwordPolicyOptions}
							/>
						)}
					</M3Section>

					<M3Section
						title="OIDC Provider"
						footer={
							oidcEnvForced
								? "OIDC is managed by server environment variables and can't be edited here."
								: undefined
						}
					>
						<SwitchRow
							title="OIDC Enabled"
							value={form.oidcEnabled}
							disabled={oidcEnvForced}
							onValueChange={(isOn) => update('oidcEnabled', isOn)}
						/>
						<FormTextField
							title="Provider Name"
							placeholder="Okta"
							text={form.oidcProviderName}
							onChangeText={(text) => update('oidcProviderName', text)}
							autocapitalization="never"
							autocorrectionDisabled
							disabled={oidcEnvForced}
						/>
						<FormTextField
							title="Provider Logo URL"
							placeholder="https://..."
							text={form.oidcProviderLogoUrl}
							onChangeText={(text) => update('oidcProviderLogoUrl', text)}
							keyboardType="url"
							textContentType="URL"
							autocapitalization="never"
							autocorrectionDisabled
							disabled={oidcEnvForced}
						/>
						<FormTextField
							title="Issuer URL"
							placeholder="https://issuer.example.com"
							text={form.oidcIssuerUrl}
							onChangeText={(text) => update('oidcIssuerUrl', text)}
							keyboardType="url"
							textContentType="URL"
							autocapitalization="never"
							autocorrectionDisabled
							disabled={oidcEnvForced}
						/>
						<FormTextField
							title="Client ID"
							placeholder="OIDC client ID"
							text={form.oidcClientId}
							onChangeText={(text) => update('oidcClientId', text)}
							autocapitalization="never"
							autocorrectionDisabled
							disabled={oidcEnvForced}
						/>
						<FormSecureField
							title="Client Secret"
							placeholder={model.oidcSecretPlaceholder}
							text={form.oidcClientSecret}
							onChangeText={(text) => update('oidcClientSecret', text)}
							disabled={oidcEnvForced}
						/>
						<FormTextField
							title="Scopes"
							placeholder="openid email profile"
							text={form.oidcScopes}
							onChangeText={(text) => update('oidcScopes', text)}
							autocapitalization="never"
							autocorrectionDisabled
							layout="stacked"
							disabled={oidcEnvForced}
						/>
					</M3Section>

					<M3Section
						title="OIDC Options"
						footer="Groups Claim is the token claim read for group memberships."
					>
						<FormTextField
							title="Groups Claim"
							placeholder="groups"
							text={form.oidcGroupsClaim}
							onChangeText={(text) => update('oidcGroupsClaim', text)}
							autocapitalization="never"
							autocorrectionDisabled
							disabled={oidcEnvForced}
						/>
						<SwitchRow
							title="Skip TLS Verify"
							value={form.oidcSkipTlsVerify}
							disabled={oidcEnvForced}
							onValueChange={(isOn) => update('oidcSkipTlsVerify', isOn)}
						/>
						<SwitchRow
							title="Auto-Redirect to Provider"
							value={form.oidcAutoRedirectToProvider}
							disabled={oidcEnvForced}
							onValueChange={(isOn) => update('oidcAutoRedirectToProvider', isOn)}
						/>
						<SwitchRow
							title="Merge Accounts"
							value={form.oidcMergeAccounts}
							disabled={oidcEnvForced}
							onValueChange={(isOn) => update('oidcMergeAccounts', isOn)}
						/>
					</M3Section>

					{model.ldapSupported ? (
						<M3Section title="Directory">
							<MaterialListItem
								headline="LDAP"
								icon="server.rack"
								iconColor={systemColors.indigo}
								trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
								onPress={model.openLdap}
							/>
						</M3Section>
					) : null}
				</ScrollView>
			</FormErrorLayout>
			<SettingsSaveBar
				hasChanges={model.hasChanges}
				isSaving={model.isSaving}
				isInteractionDisabled={model.isLoading}
				onSave={() => void model.save()}
				onRevert={model.revertChanges}
			/>
		</View>
	);
}
