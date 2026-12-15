import { describe, expect, it } from 'vite-plus/test';
import { automationRows, differingSettings } from '../environment-settings';

describe('environment automations', () => {
	it('shows only advertised jobs and respects the vulnerability feature switch', () => {
		const rows = automationRows({
			pollingEnabled: 'true',
			pollingInterval: '0 * * * *',
			featureVulnerabilityManagementEnabled: 'false',
			imageAutoPatchEnabled: 'true',
			vulnerabilityScanEnabled: 'false'
		});
		expect(rows.map((row) => row.summary)).toEqual(['On · Every hour']);
	});
	it('compares distinct non-sensitive values without counting missing settings', () => {
		const values = { autoUpdate: 'true', autoUpdateInterval: '0 * * * *', githubToken: 'masked' };
		const diff = differingSettings(values, [
			{ key: 'autoUpdate', value: 'true' },
			{ key: 'autoUpdate', value: 'false', scope: 'manager' },
			{ key: 'autoUpdateInterval', value: '0 3 * * *' },
			{ key: 'pruneAfterUpdating', value: 'false' },
			{ key: 'githubToken', value: '', sensitive: true }
		]);
		expect(diff).toEqual(['autoUpdateInterval']);
		expect(automationRows(values, new Set(diff))[0]?.summary).toBe('On\nMixed: Schedule');
		expect(automationRows(values, new Set([...diff, 'autoUpdate']))[0]?.summary).toBe(
			'Mixed: Enabled, Schedule'
		);
	});
});
