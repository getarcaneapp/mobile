import { detailRow, type DetailRow, type DetailSection } from '../shared/detail-rows.types';

export type LdapConfiguration = {
	supported: boolean;
	enabled: boolean;
	status: DetailRow[];
	sections: DetailSection[];
};

export function ldapConfiguration(settings: Readonly<Record<string, string>>): LdapConfiguration {
	const flag = (key: string, fallback: boolean) => {
		const value = settings[key]?.trim().toLowerCase();
		return value === undefined || value === '' ? fallback : value === 'true';
	};
	const toggle = (label: string, key: string, fallback: boolean): DetailRow => ({
		label,
		value: flag(key, fallback) ? 'On' : 'Off'
	});
	const text = (label: string, key: string, fallback?: string) =>
		detailRow(label, settings[key] ?? fallback);
	const code = (label: string, key: string, fallback?: string) =>
		detailRow(label, settings[key] ?? fallback, 'code');

	const enabled = flag('ldapEnabled', false);
	const hasStoredBindPassword = (settings.ldapBindPassword ?? '') !== '';
	return {
		supported: settings.ldapEnabled !== undefined,
		enabled,
		status: [{ label: 'Status', value: enabled ? 'Enabled' : 'Disabled' }],
		sections: [
			{
				title: 'Connection',
				rows: [
					code('Server URL', 'ldapUrl'),
					code('Bind DN', 'ldapBindDn'),
					detailRow('Bind Password', hasStoredBindPassword ? 'Stored' : undefined),
					code('Base DN', 'ldapBase'),
					toggle('StartTLS', 'ldapStartTls', true),
					toggle('Skip TLS Verify', 'ldapSkipCertVerify', false)
				]
			},
			{
				title: 'Filters',
				rows: [
					code('User Filter', 'ldapUserSearchFilter', '(objectClass=person)'),
					code('Group Filter', 'ldapUserGroupSearchFilter', '(objectClass=groupOfNames)')
				]
			},
			{
				title: 'Attributes',
				rows: [
					text('Unique Identifier', 'ldapAttributeUserUniqueIdentifier'),
					text('Username', 'ldapAttributeUserUsername'),
					text('Email', 'ldapAttributeUserEmail'),
					text('Display Name', 'ldapAttributeUserDisplayName', 'cn'),
					text('Profile Picture', 'ldapAttributeUserProfilePicture'),
					text('Group Member', 'ldapAttributeGroupMember', 'member'),
					text('Group Name', 'ldapAttributeGroupName')
				]
			},
			{
				title: 'Sync',
				rows: [
					text('Sync Schedule', 'ldapSyncInterval', '0 * * * *'),
					toggle('Disable Removed Users', 'ldapSoftDeleteUsers', true)
				]
			}
		]
	};
}
