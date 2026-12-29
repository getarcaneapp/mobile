import { describe, expect, it } from 'vite-plus/test';

import { ContainerRegistry } from '@/sdk/models/containerRegistry/ContainerRegistry';

import { pushBlocker, pushDestination } from '../image-push';

const registry = (changes: Partial<ContainerRegistry> = {}) =>
	ContainerRegistry.make({
		id: 'ghcr',
		url: 'ghcr.io',
		username: 'robot',
		insecure: false,
		enabled: true,
		registryType: 'generic',
		createdAt: '',
		updatedAt: '',
		...changes
	});

const draft = (changes = {}) => ({ registryId: '', repository: '', pushTag: '1.0', ...changes });

describe('push access', () => {
	const access = {
		generation: 'v3' as const,
		hasPushPermission: true,
		canListRegistries: true,
		registries: [registry()]
	};

	it('needs the push permission on v3 only', () => {
		expect(pushBlocker(access)).toBeUndefined();
		expect(pushBlocker({ ...access, hasPushPermission: false })).toContain('push images');
		expect(
			pushBlocker({ ...access, generation: 'legacy', hasPushPermission: false })
		).toBeUndefined();
	});

	it('says when registries are hidden or missing, but not while they load', () => {
		expect(pushBlocker({ ...access, canListRegistries: false })).toContain('view container');
		expect(pushBlocker({ ...access, registries: [] })).toContain('No enabled');
		expect(pushBlocker({ ...access, registries: undefined })).toBeUndefined();
	});
});

describe('push destination', () => {
	const reference = (url: string, repository = 'acme/app') =>
		pushDestination(draft({ repository }), [registry({ url })]).reference;

	it('builds the reference from the registry URL like the server does', () => {
		expect(reference('ghcr.io')).toBe('ghcr.io/acme/app:1.0');
		expect(reference('https://GHCR.io/team/', 'app')).toBe('ghcr.io/team/app:1.0');
		expect(reference('http://registry.local:5000')).toBe('registry.local:5000/acme/app:1.0');
		expect(reference('https://index.docker.io/v1/')).toBe('docker.io/acme/app:1.0');
		expect(reference('registry-1.docker.io')).toBe('docker.io/acme/app:1.0');
		expect(reference('')).toBe('docker.io/acme/app:1.0');
	});

	it('rejects a one-word host, which Docker would read as a Docker Hub name', () => {
		const push = (url: string) =>
			pushDestination(draft({ repository: 'acme/app' }), [registry({ url })]);
		for (const url of ['registry', 'https://registry', 'http://registry/team'])
			expect(push(url)).toMatchObject({ error: expect.stringContaining('registry:5000') });
		expect(push('registry:5000').reference).toBe('registry:5000/acme/app:1.0');
		expect(push('http://localhost').reference).toBe('localhost/acme/app:1.0');
	});

	it('offers the configured repository names and takes no other', () => {
		const registries = [registry({ repositoryNames: ['acme/app', 'acme/web'] })];
		const unset = pushDestination(draft({ repository: 'other' }), registries);
		expect(unset.repository).toBe('');
		expect(unset.repositoryOptions?.map(({ value }) => value)).toEqual([
			'',
			'acme/app',
			'acme/web'
		]);
		expect(unset.error).toBe('Select a repository.');
		const chosen = pushDestination(draft({ repository: 'acme/web' }), registries);
		expect(chosen.reference).toBe('ghcr.io/acme/web:1.0');
		expect(chosen.repositoryOptions).toHaveLength(2);
	});

	it('takes a typed repository from servers before 2.7, which send no names', () => {
		const older = ContainerRegistry.decode({
			id: 'old',
			url: 'ghcr.io',
			username: 'robot',
			insecure: false,
			enabled: true,
			registryType: 'generic',
			createdAt: '',
			updatedAt: ''
		});
		const destination = pushDestination(draft({ repository: 'acme/app' }), [older]);
		expect(destination.repositoryOptions).toBeUndefined();
		expect(destination.reference).toBe('ghcr.io/acme/app:1.0');
		expect(pushDestination(draft(), [older]).error).toBe('Enter a repository.');
	});

	it('preselects the only registry and repository, never a replacement for a missing one', () => {
		const only = registry({ repositoryNames: ['acme/app'] });
		expect(pushDestination(draft(), [only]).reference).toBe('ghcr.io/acme/app:1.0');
		expect(pushDestination(draft({ registryId: 'gone' }), [only]).error).toBe('Select a registry.');
		const several = pushDestination(draft(), [only, registry({ id: 'quay', url: 'quay.io' })]);
		expect(several.registryId).toBe('');
		expect(several.registryOptions.map(({ label }) => label)).toEqual([
			'Select…',
			'ghcr.io',
			'quay.io'
		]);
	});

	it('rejects names and tags no registry accepts', () => {
		const error = (changes: object) =>
			pushDestination(draft({ repository: 'acme/app', ...changes }), [registry()]).error;
		const malformed = ['Acme/app', 'acme//app', 'app:1.0', '-app', 'my app', '/app'];
		const badSeparators = ['acme/my..app', 'acme/my___app', 'acme/my._app', 'acme/app-'];
		for (const repository of malformed.concat(badSeparators))
			expect(error({ repository })).toContain('not a valid repository');
		for (const repository of ['acme/my__app', 'acme/my---app', 'a/b.c_d-e'])
			expect(error({ repository })).toBeUndefined();
		for (const pushTag of ['.1', '-1', 'a/b', '1 0', 'a'.repeat(129)])
			expect(error({ pushTag })).toContain('not a valid tag');
		expect(error({ pushTag: ' ' })).toBe('Enter a tag.');
		expect(error({ repository: 'my_app.web-ui', pushTag: '_V1.0-rc' })).toBeUndefined();
	});
});
