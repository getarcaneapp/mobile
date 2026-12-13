export type LdapForm = {
	ldapEnabled: boolean;
	ldapUrl: string;
	ldapBindDn: string;
	ldapBindPassword: string;
	ldapClearBindPassword: boolean;
	ldapBase: string;
	ldapUserSearchFilter: string;
	ldapUserGroupSearchFilter: string;
	ldapSkipCertVerify: boolean;
	ldapStartTls: boolean;
	ldapAttributeUserUniqueIdentifier: string;
	ldapAttributeUserUsername: string;
	ldapAttributeUserEmail: string;
	ldapAttributeUserDisplayName: string;
	ldapAttributeUserProfilePicture: string;
	ldapAttributeGroupMember: string;
	ldapAttributeGroupName: string;
	ldapSoftDeleteUsers: boolean;
	ldapSyncInterval: string;
};

export type LdapTextKey = {
	[Key in keyof LdapForm]: LdapForm[Key] extends string ? Key : never;
}[keyof LdapForm];

export const ldapTextKeys = [
	'ldapUrl',
	'ldapBindDn',
	'ldapBase',
	'ldapUserSearchFilter',
	'ldapUserGroupSearchFilter',
	'ldapAttributeUserUniqueIdentifier',
	'ldapAttributeUserUsername',
	'ldapAttributeUserEmail',
	'ldapAttributeUserDisplayName',
	'ldapAttributeUserProfilePicture',
	'ldapAttributeGroupMember',
	'ldapAttributeGroupName',
	'ldapSyncInterval'
] as const satisfies readonly Exclude<LdapTextKey, 'ldapBindPassword'>[];

const ldapBoolKeys = [
	'ldapEnabled',
	'ldapSkipCertVerify',
	'ldapStartTls',
	'ldapSoftDeleteUsers'
] as const;

const requiredWhenEnabled: { key: (typeof ldapTextKeys)[number]; label: string }[] = [
	{ key: 'ldapUrl', label: 'Server URL' },
	{ key: 'ldapBindDn', label: 'Bind DN' },
	{ key: 'ldapBase', label: 'Base DN' },
	{ key: 'ldapAttributeUserUniqueIdentifier', label: 'Unique Identifier Attribute' },
	{ key: 'ldapAttributeUserUsername', label: 'Username Attribute' },
	{ key: 'ldapSyncInterval', label: 'Sync Schedule' }
];

export const initialLdapForm: LdapForm = {
	ldapEnabled: false,
	ldapUrl: '',
	ldapBindDn: '',
	ldapBindPassword: '',
	ldapClearBindPassword: false,
	ldapBase: '',
	ldapUserSearchFilter: '(objectClass=person)',
	ldapUserGroupSearchFilter: '(objectClass=groupOfNames)',
	ldapSkipCertVerify: false,
	ldapStartTls: true,
	ldapAttributeUserUniqueIdentifier: '',
	ldapAttributeUserUsername: '',
	ldapAttributeUserEmail: '',
	ldapAttributeUserDisplayName: 'cn',
	ldapAttributeUserProfilePicture: '',
	ldapAttributeGroupMember: 'member',
	ldapAttributeGroupName: '',
	ldapSoftDeleteUsers: true,
	ldapSyncInterval: '0 * * * *'
};

export type LdapSettingsState = {
	form: LdapForm;
	supported: boolean;
	hasStoredBindPassword: boolean;
	localAuthEnabled: boolean;
	oidcEnabled: boolean;
};

export function ldapStateFromSettings(dict: Readonly<Record<string, string>>): LdapSettingsState {
	const flag = (key: string, fallback: boolean) => {
		const value = dict[key]?.trim().toLowerCase();
		return value === undefined || value === '' ? fallback : value === 'true';
	};
	const form: LdapForm = { ...initialLdapForm };
	for (const key of ldapTextKeys) form[key] = dict[key] ?? initialLdapForm[key];
	for (const key of ldapBoolKeys) form[key] = flag(key, initialLdapForm[key]);
	return {
		form,
		supported: dict.ldapEnabled !== undefined,
		hasStoredBindPassword: (dict.ldapBindPassword ?? '') !== '',
		localAuthEnabled: flag('authLocalEnabled', true),
		oidcEnabled: flag('oidcEnabled', false)
	};
}

export function sameLdapForm(lhs: LdapForm, rhs: LdapForm): boolean {
	return (Object.keys(lhs) as (keyof LdapForm)[]).every((key) => lhs[key] === rhs[key]);
}

export function ldapValidationError(
	form: LdapForm,
	state: Pick<LdapSettingsState, 'hasStoredBindPassword' | 'localAuthEnabled' | 'oidcEnabled'>
): string | undefined {
	if (!form.ldapEnabled && !state.localAuthEnabled && !state.oidcEnabled) {
		return 'Keep at least one sign-in method enabled.';
	}
	if (!form.ldapEnabled) return undefined;
	const missing = requiredWhenEnabled
		.filter(({ key }) => form[key].trim() === '')
		.map(({ label }) => label);
	const needsPassword =
		(!state.hasStoredBindPassword || form.ldapClearBindPassword) &&
		form.ldapBindPassword.trim() === '';
	if (needsPassword) missing.push('Bind Password');
	if (missing.length === 0) return undefined;
	return `Required when LDAP is enabled: ${missing.join(', ')}.`;
}

export function ldapSettingsBody(form: LdapForm): Record<string, string> {
	const body: Record<string, string> = {};
	for (const key of ldapBoolKeys) body[key] = String(form[key]);
	for (const key of ldapTextKeys) body[key] = form[key].trim();
	if (form.ldapClearBindPassword) body.ldapBindPassword = '';
	else if (form.ldapBindPassword !== '') body.ldapBindPassword = form.ldapBindPassword;
	return body;
}

export function storedBindPasswordAfterSave(form: LdapForm, hadStoredPassword: boolean): boolean {
	if (form.ldapClearBindPassword) return false;
	return hadStoredPassword || form.ldapBindPassword !== '';
}
