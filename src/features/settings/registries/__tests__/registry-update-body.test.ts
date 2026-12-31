import { describe, expect, it, vi } from 'vite-plus/test';

import type { ContainerRegistry } from '@/sdk/models/containerRegistry/ContainerRegistry';

import { populate, registryUpdateBody } from '../use-registry-form';

vi.mock('expo-router', () => ({}));
vi.mock('@/stores/client-manager', () => ({}));
vi.mock('@/ui/components/use-unsaved-changes', () => ({}));
vi.mock('@/ui/toast', () => ({}));
vi.mock('../../shared/settings-routes', () => ({}));

const registry: ContainerRegistry = {
	id: 'r1',
	url: 'https://1234.dkr.ecr.us-east-1.amazonaws.com',
	username: 'deploy',
	insecure: false,
	enabled: true,
	registryType: 'ecr',
	awsAccessKeyId: 'AKIA',
	awsRegion: 'us-east-1',
	repositoryNames: [],
	createdAt: '2026-01-01T00:00:00Z',
	updatedAt: '2026-01-01T00:00:00Z'
};

describe('registryUpdateBody', () => {
	it('sends cleared fields so the server can clear them', () => {
		const draft = { ...populate(registry), awsAccessKeyId: '', username: '' };
		const body = registryUpdateBody(registry, draft, undefined);
		expect(body.awsAccessKeyId).toBe('');
		expect(body.username).toBe('');
	});

	it('omits unchanged fields and blank secrets', () => {
		const body = registryUpdateBody(registry, populate(registry), undefined);
		expect(body.awsAccessKeyId).toBeUndefined();
		expect(body.awsRegion).toBeUndefined();
		expect(body.token).toBeUndefined();
		expect(body.awsSecretAccessKey).toBeUndefined();
	});
});
