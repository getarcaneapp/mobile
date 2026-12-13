import { describe, expect, it } from 'vite-plus/test';

import {
	initialLdapForm,
	ldapSettingsBody,
	ldapStateFromSettings,
	ldapValidationError,
	sameLdapForm,
	storedBindPasswordAfterSave
} from '../ldap-settings-model';

const configured = {
	ldapEnabled: 'true',
	ldapUrl: 'ldaps://ldap.example.com',
	ldapBindDn: 'cn=arcane,dc=example,dc=com',
	ldapBindPassword: '********',
	ldapBase: 'dc=example,dc=com',
	ldapAttributeUserUniqueIdentifier: 'entryUUID',
	ldapAttributeUserUsername: 'uid',
	ldapSyncInterval: '0 * * * *',
	ldapStartTls: 'false',
	authLocalEnabled: 'false',
	oidcEnabled: 'false'
};

describe('LDAP settings state', () => {
	it('reads settings and keeps server defaults for missing keys', () => {
		const state = ldapStateFromSettings(configured);
		expect(state.supported).toBe(true);
		expect(state.hasStoredBindPassword).toBe(true);
		expect(state.localAuthEnabled).toBe(false);
		expect(state.form.ldapEnabled).toBe(true);
		expect(state.form.ldapStartTls).toBe(false);
		expect(state.form.ldapSoftDeleteUsers).toBe(true);
		expect(state.form.ldapAttributeGroupMember).toBe('member');
		expect(state.form.ldapBindPassword).toBe('');
	});

	it('reports servers without LDAP', () => {
		expect(ldapStateFromSettings({ authLocalEnabled: 'true' }).supported).toBe(false);
	});

	it('compares forms field by field', () => {
		expect(sameLdapForm(initialLdapForm, { ...initialLdapForm })).toBe(true);
		expect(sameLdapForm(initialLdapForm, { ...initialLdapForm, ldapUrl: 'x' })).toBe(false);
	});
});

describe('LDAP validation', () => {
	const state = ldapStateFromSettings(configured);

	it('accepts a complete configuration with a stored password', () => {
		expect(ldapValidationError(state.form, state)).toBeUndefined();
	});

	it('lists missing required fields', () => {
		const error = ldapValidationError({ ...state.form, ldapUrl: ' ', ldapBase: '' }, state);
		expect(error).toBe('Required when LDAP is enabled: Server URL, Base DN.');
	});

	it('requires a new password when clearing the stored one', () => {
		const error = ldapValidationError({ ...state.form, ldapClearBindPassword: true }, state);
		expect(error).toContain('Bind Password');
	});

	it('keeps at least one sign-in method', () => {
		expect(ldapValidationError({ ...state.form, ldapEnabled: false }, state)).toBe(
			'Keep at least one sign-in method enabled.'
		);
		expect(
			ldapValidationError(
				{ ...state.form, ldapEnabled: false },
				{ ...state, localAuthEnabled: true }
			)
		).toBeUndefined();
	});
});

describe('LDAP settings body', () => {
	it('sends every LDAP key and omits an unchanged password', () => {
		const body = ldapSettingsBody({ ...initialLdapForm, ldapUrl: ' ldaps://x ' });
		expect(body.ldapUrl).toBe('ldaps://x');
		expect(body.ldapStartTls).toBe('true');
		expect(body.ldapSyncInterval).toBe('0 * * * *');
		expect('ldapBindPassword' in body).toBe(false);
		expect('ldapClearBindPassword' in body).toBe(false);
	});

	it('sends a new password or clears the stored one', () => {
		expect(
			ldapSettingsBody({ ...initialLdapForm, ldapBindPassword: 's3cret' }).ldapBindPassword
		).toBe('s3cret');
		expect(
			ldapSettingsBody({
				...initialLdapForm,
				ldapBindPassword: 'ignored',
				ldapClearBindPassword: true
			}).ldapBindPassword
		).toBe('');
	});
});

describe('stored bind password after save', () => {
	it('tracks whether a password remains on the server', () => {
		expect(storedBindPasswordAfterSave(initialLdapForm, true)).toBe(true);
		expect(storedBindPasswordAfterSave(initialLdapForm, false)).toBe(false);
		expect(storedBindPasswordAfterSave({ ...initialLdapForm, ldapBindPassword: 'x' }, false)).toBe(
			true
		);
		expect(
			storedBindPasswordAfterSave({ ...initialLdapForm, ldapClearBindPassword: true }, true)
		).toBe(false);
	});
});
