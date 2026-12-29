import { describe, expect, it } from 'vite-plus/test';

import type { FederatedCredential } from '@/sdk/models/federated/FederatedCredential';

import { federatedCredentialSections } from '../federated-credential-sections';

const credential: FederatedCredential = {
	id: 'c1',
	name: 'deploy',
	enabled: true,
	issuerUrl: 'https://token.actions.githubusercontent.com',
	audiences: ['https://arcane.example.com', 'arcane'],
	subjectClaim: 'sub',
	subjectMatch: 'repo:getarcaneapp/*:ref:refs/heads/main',
	matchType: 'glob',
	roleId: 'role_deployer',
	identityUserId: 'u1',
	tokenTtlSeconds: 300,
	createdAt: '2026-01-02T03:04:05Z'
};

const rows = (value: FederatedCredential) =>
	new Map(
		federatedCredentialSections(value)
			.flatMap((section) => section.rows)
			.map((row) => [row.label, row])
	);

describe('federated credential sections', () => {
	it('stacks the long identity values and lists one audience per line', () => {
		const result = rows(credential);
		expect(result.get('Issuer')?.stacked).toBe('code');
		expect(result.get('Match')).toEqual({
			label: 'Match',
			value: credential.subjectMatch,
			stacked: 'code'
		});
		expect(result.get('Match type')?.value).toBe('Glob');
		expect(result.get('Audiences')?.value).toBe('https://arcane.example.com\narcane');
	});

	it('falls back to identifiers and leaves out missing values', () => {
		const result = rows({ ...credential, description: null, expiresAt: null });
		expect(result.get('Role')?.value).toBe('role_deployer');
		expect(result.get('Service user')?.value).toBe('u1');
		expect(result.get('Agent')?.value).toBe('Global');
		for (const label of ['Description', 'Last used', 'Expires'])
			expect(result.has(label)).toBe(false);
	});

	it('shows names, the description and dates when the server sends them', () => {
		const result = rows({
			...credential,
			enabled: false,
			description: 'Deploys from CI',
			roleName: 'Deployer',
			environmentId: 'e1',
			environmentName: 'Production',
			serviceUsername: 'svc-deploy',
			expiresAt: '2027-01-02T03:04:05Z'
		});
		expect(result.get('Status')?.value).toBe('Disabled');
		expect(result.get('Description')?.value).toBe('Deploys from CI');
		expect(result.get('Role')?.value).toBe('Deployer');
		expect(result.get('Agent')?.value).toBe('Production');
		expect(result.get('Service user')?.value).toBe('svc-deploy');
		expect(result.get('Expires')?.value).toContain('2027');
	});
});
