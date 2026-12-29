import { describe, expect, it } from 'vite-plus/test';

import { ldapConfiguration, type LdapConfiguration } from '../ldap-settings-model';

const bindDn = 'cn=arcane,ou=service accounts,dc=example,dc=com';

const configured = {
	ldapEnabled: 'true',
	ldapUrl: 'ldaps://ldap.example.com',
	ldapBindDn: bindDn,
	ldapBindPassword: 'hunter2',
	ldapBase: 'dc=example,dc=com',
	ldapAttributeUserUniqueIdentifier: 'entryUUID',
	ldapAttributeUserEmail: ' ',
	ldapStartTls: 'false',
	ldapSyncInterval: '*/30 * * * *'
};

const row = (configuration: LdapConfiguration, label: string) =>
	[...configuration.status, ...configuration.sections.flatMap((section) => section.rows)].find(
		(item) => item.label === label
	);

describe('LDAP configuration', () => {
	it('reads the stored settings', () => {
		const configuration = ldapConfiguration(configured);
		expect(configuration.supported).toBe(true);
		expect(configuration.enabled).toBe(true);
		expect(row(configuration, 'Status')?.value).toBe('Enabled');
		expect(row(configuration, 'Bind DN')).toEqual({
			label: 'Bind DN',
			value: bindDn,
			stacked: 'code'
		});
		expect(row(configuration, 'Unique Identifier')?.value).toBe('entryUUID');
		expect(row(configuration, 'StartTLS')?.value).toBe('Off');
		expect(row(configuration, 'Sync Schedule')?.value).toBe('*/30 * * * *');
	});

	it('keeps server defaults for missing keys', () => {
		const configuration = ldapConfiguration({ ldapEnabled: 'false' });
		expect(configuration.enabled).toBe(false);
		expect(row(configuration, 'Status')?.value).toBe('Disabled');
		expect(row(configuration, 'User Filter')?.value).toBe('(objectClass=person)');
		expect(row(configuration, 'StartTLS')?.value).toBe('On');
		expect(row(configuration, 'Skip TLS Verify')?.value).toBe('Off');
		expect(row(configuration, 'Group Member')?.value).toBe('member');
	});

	it('names empty settings', () => {
		const configuration = ldapConfiguration({ ...configured, ldapBase: '' });
		expect(row(configuration, 'Base DN')).toEqual({ label: 'Base DN', value: 'Not set' });
		expect(row(configuration, 'Email')?.value).toBe('Not set');
	});

	it('never exposes the bind password', () => {
		const configuration = ldapConfiguration(configured);
		expect(row(configuration, 'Bind Password')?.value).toBe('Stored');
		expect(JSON.stringify(configuration)).not.toContain('hunter2');
		expect(
			row(ldapConfiguration({ ...configured, ldapBindPassword: '' }), 'Bind Password')?.value
		).toBe('Not set');
	});

	it('reports servers without LDAP', () => {
		expect(ldapConfiguration({ authLocalEnabled: 'true' }).supported).toBe(false);
	});
});
