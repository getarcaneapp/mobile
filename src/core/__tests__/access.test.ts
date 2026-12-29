import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { canAccessTab, LoginCapabilities, type AccessContext } from '../auth/access';
import { ServerCapabilities } from '../../sdk/client/ServerCapabilities';
import { User } from '../../sdk/models/user/User';

const user = (overrides: Partial<User> = {}): User =>
	({ id: 'u', username: 'u', roles: [], ...overrides }) as User;

const context = (overrides: Partial<AccessContext>): AccessContext => ({
	currentUser: user(),
	serverCapabilities: ServerCapabilities.make(),
	permissionsManifest: undefined,
	activeEnvironmentID: '0',
	allEnvironmentsPreview: false,
	advancedFeatures: true,
	...overrides
});

describe('LoginCapabilities', () => {
	it('only an explicit false disables local auth', () => {
		assert.equal(LoginCapabilities.fromPublicSettings([]).localAuthEnabled, true);
		const caps = LoginCapabilities.fromPublicSettings([
			{ key: 'authLocalEnabled', value: ' FALSE ' },
			{ key: 'oidcEnabled', value: 'true' },
			{ key: 'oidcProviderName', value: 'Pocket ID' }
		] as never);
		assert.deepEqual(caps, {
			localAuthEnabled: false,
			ldapEnabled: false,
			oidcEnabled: true,
			oidcProviderName: 'Pocket ID',
			oidcProviderLogoURL: ''
		});
	});

	it('keeps password sign-in available when LDAP is enabled', () => {
		const caps = LoginCapabilities.fromPublicSettings([
			{ key: 'authLocalEnabled', value: 'false' },
			{ key: 'ldapEnabled', value: 'true' }
		] as never);
		assert.equal(caps.ldapEnabled, true);
		assert.equal(caps.localAuthEnabled, true);
	});
});

describe('canAccessTab', () => {
	it('denies everything without a user', () => {
		assert.equal(canAccessTab('dashboard', context({ currentUser: undefined })), false);
	});
	it('without a manifest, admin tabs need admin', () => {
		assert.equal(canAccessTab('activities', context({})), true);
		assert.equal(canAccessTab('containers', context({})), true);
		assert.equal(canAccessTab('users', context({})), false);
		assert.equal(
			canAccessTab('users', context({ currentUser: user({ roles: ['admin'] } as never) })),
			true
		);
	});
	it("v2: uses the permissions manifest's access surfaces per environment", () => {
		const manifest = {
			resources: [],
			presets: [],
			accessSurfaces: [
				{
					id: 'route.containers',
					kind: 'route',
					label: 'Containers',
					accessMode: 'permissions',
					matchMode: 'any-of',
					scopeMode: 'selected-env-plus-global',
					permissions: ['containers:list'],
					children: []
				}
			]
		} as never;
		const v2User = user({ permissionsByEnv: { '1': ['containers:list'] } } as never);
		const base = context({
			currentUser: v2User,
			serverCapabilities: ServerCapabilities.make('rbac'),
			permissionsManifest: manifest
		});
		assert.equal(canAccessTab('containers', { ...base, activeEnvironmentID: '0' }), false);
		assert.equal(canAccessTab('containers', { ...base, activeEnvironmentID: '1' }), true);
		assert.equal(
			canAccessTab('containers', {
				...base,
				activeEnvironmentID: '0',
				allEnvironmentsPreview: true
			}),
			true
		);
		assert.equal(canAccessTab('dashboard', { ...base, activeEnvironmentID: '0' }), true);
	});
	it('shows activities to anyone who can read them on any agent, and retention to admins', () => {
		const surface = (id: string, scopeMode: string, permissions: string[]) => ({
			id,
			kind: 'route',
			label: id,
			accessMode: 'permissions',
			matchMode: 'any-of',
			scopeMode,
			permissions,
			children: []
		});
		const signedIn = (currentUser: User, activityPermissions: string[]) =>
			context({
				currentUser,
				serverCapabilities: ServerCapabilities.make('rbac'),
				permissionsManifest: {
					resources: [],
					presets: [],
					accessSurfaces: [
						surface('route.activities', 'any-effective-scope', activityPermissions),
						surface('settings.category.activity', 'global-only', ['settings:read'])
					]
				} as never
			});
		const reader = user({ permissionsByEnv: { '1': ['activities:read'] } } as never);
		const other = user({ permissionsByEnv: { '1': ['containers:list'] } } as never);
		for (const permissions of [['activities:read'], ['activities:list', 'activities:read']]) {
			assert.equal(canAccessTab('activities', signedIn(reader, permissions)), true);
			assert.equal(canAccessTab('activityHistory', signedIn(reader, permissions)), false);
			assert.equal(canAccessTab('activities', signedIn(other, permissions)), false);
		}
		const admin = user({ roles: ['admin'] } as never);
		assert.equal(canAccessTab('activityHistory', context({})), false);
		assert.equal(canAccessTab('activityHistory', context({ currentUser: admin })), true);
	});
	it('hides Podman from users who can only play Kube YAML', () => {
		const surface = (id: string, matchMode: string, permissions: string[]) => ({
			id,
			kind: 'route',
			label: id,
			accessMode: 'permissions',
			matchMode,
			scopeMode: 'selected-env-plus-global',
			permissions,
			children: []
		});
		const canOpenPodman = (...permissions: string[]) =>
			canAccessTab(
				'podman',
				context({
					currentUser: user({ permissionsByEnv: { '0': permissions } } as never),
					serverCapabilities: ServerCapabilities.make('rbac'),
					apiGeneration: 'v3',
					podmanEnvironmentIDs: new Set(['0']),
					permissionsManifest: {
						resources: [],
						presets: [],
						accessSurfaces: [
							surface('route.podman', 'any-of', ['podman-pods:list', 'podman-pods:read']),
							surface('route.podman.kube', 'all-of', ['podman:read', 'podman-kube:create']),
							surface('route.podman.secrets', 'any-of', [
								'podman-secrets:list',
								'podman-secrets:read'
							])
						]
					} as never
				})
			);
		assert.equal(canOpenPodman('podman:read', 'podman-kube:create'), false);
		assert.equal(canOpenPodman('podman:read', 'podman-kube:create', 'podman-pods:list'), true);
		assert.equal(canOpenPodman('podman:read', 'podman-secrets:list'), true);
	});
	it('hides diagnostics unless the server lists its surface', () => {
		const admin = user({ roles: ['admin'] } as never);
		assert.equal(canAccessTab('diagnostics', context({ currentUser: admin })), false);

		const base = context({
			currentUser: user({
				permissionsByEnv: { [User.globalPermissionsKey]: ['diagnostics:read'] }
			} as never),
			serverCapabilities: ServerCapabilities.make('rbac'),
			permissionsManifest: {
				resources: [],
				presets: [],
				accessSurfaces: [
					{
						id: 'settings.category.diagnostics',
						kind: 'settings-category',
						label: 'Diagnostics',
						accessMode: 'permissions',
						matchMode: 'any-of',
						scopeMode: 'global-only',
						permissions: ['diagnostics:read'],
						children: []
					}
				]
			} as never
		});
		assert.equal(canAccessTab('diagnostics', base), true);
		assert.equal(canAccessTab('diagnostics', { ...base, currentUser: user() }), false);
	});
	it('checks topology and the network list separately', () => {
		const surface = (id: string, permission: string) => ({
			id,
			kind: 'route',
			label: id,
			accessMode: 'permissions',
			matchMode: 'any-of',
			scopeMode: 'selected-env-plus-global',
			permissions: [permission],
			children: []
		});
		const signedIn = (permission: string) =>
			context({
				currentUser: user({ permissionsByEnv: { '0': [permission] } } as never),
				serverCapabilities: ServerCapabilities.make('rbac'),
				permissionsManifest: {
					resources: [],
					presets: [],
					accessSurfaces: [
						surface('route.networks', 'networks:list'),
						surface('route.networks.topology', 'networks:read')
					]
				} as never
			});
		assert.equal(canAccessTab('networks', signedIn('networks:list')), true);
		assert.equal(canAccessTab('networkTopology', signedIn('networks:list')), false);
		assert.equal(canAccessTab('networks', signedIn('networks:read')), false);
		assert.equal(canAccessTab('networkTopology', signedIn('networks:read')), true);
	});
	it('shows Build Image to people who can build on the selected agent', () => {
		const surface = (id: string, scopeMode: string, permission: string) => ({
			id,
			kind: 'settings-category',
			label: id,
			accessMode: 'permissions',
			matchMode: 'any-of',
			scopeMode,
			permissions: [permission],
			children: []
		});
		const manifest = {
			resources: [],
			presets: [],
			accessSurfaces: [
				surface('settings.category.build', 'global-only', 'settings:read'),
				surface('route.images.builds', 'selected-env-plus-global', 'images:build')
			]
		} as never;
		const builder = user({ permissionsByEnv: { '1': ['images:build'] } } as never);
		const settingsReader = user({
			permissionsByEnv: { [User.globalPermissionsKey]: ['settings:read'] }
		} as never);
		const base = context({
			currentUser: builder,
			serverCapabilities: ServerCapabilities.make('rbac'),
			permissionsManifest: manifest,
			activeEnvironmentID: '1'
		});
		assert.equal(canAccessTab('builds', base), true);
		assert.equal(canAccessTab('builds', { ...base, activeEnvironmentID: '0' }), false);
		assert.equal(canAccessTab('builds', { ...base, advancedFeatures: false }), false);
		assert.equal(canAccessTab('builds', { ...base, currentUser: settingsReader }), false);
	});
});

describe('canAccessTab podman', () => {
	const podmanUser = user({ permissionsByEnv: { '1': ['podman:read'] } } as never);
	const base = context({
		currentUser: podmanUser,
		activeEnvironmentID: '1',
		apiGeneration: 'v3',
		podmanEnvironmentIDs: new Set(['1'])
	});

	it('needs Arcane v3 and a detected engine on an agent the user can read', () => {
		assert.equal(canAccessTab('podman', base), true);
		assert.equal(canAccessTab('podman', { ...base, apiGeneration: 'legacy' }), false);
		assert.equal(canAccessTab('podman', { ...base, podmanEnvironmentIDs: new Set() }), false);
		assert.equal(canAccessTab('podman', { ...base, podmanEnvironmentIDs: undefined }), false);
		assert.equal(
			canAccessTab('podman', {
				...base,
				activeEnvironmentID: '2',
				podmanEnvironmentIDs: new Set(['2'])
			}),
			false
		);
		assert.equal(
			canAccessTab('podman', {
				...base,
				activeEnvironmentID: '0',
				podmanEnvironmentIDs: new Set(['1'])
			}),
			true
		);
		assert.equal(
			canAccessTab('podman', { ...base, currentUser: user({ permissionsByEnv: {} } as never) }),
			false
		);
	});
});

describe('canAccessTab groups', () => {
	const groupsSurface = {
		id: 'settings.category.groups',
		kind: 'settings-category',
		label: 'Groups',
		accessMode: 'permissions',
		matchMode: 'any-of',
		scopeMode: 'global-only',
		permissions: ['groups:list', 'groups:read'],
		children: []
	};
	const manifest = { resources: [], presets: [], accessSurfaces: [groupsSurface] } as never;
	const reader = user({ permissionsByEnv: { global: ['groups:list'] } } as never);
	const base = context({ currentUser: reader, apiGeneration: 'v3', permissionsManifest: manifest });

	it('needs Arcane v3 with groups in the manifest and groups:list', () => {
		assert.equal(canAccessTab('groups', base), true);
		assert.equal(canAccessTab('groups', { ...base, apiGeneration: 'legacy' }), false);
		assert.equal(canAccessTab('groups', { ...base, permissionsManifest: undefined }), false);
		assert.equal(
			canAccessTab('groups', {
				...base,
				permissionsManifest: { resources: [], presets: [], accessSurfaces: [] } as never
			}),
			false
		);
		assert.equal(
			canAccessTab('groups', { ...base, currentUser: user({ permissionsByEnv: {} } as never) }),
			false
		);
	});

	it('includes environments reachable only through resource grants in all-environments mode', () => {
		const containersSurface = {
			id: 'route.containers',
			kind: 'route',
			label: 'Containers',
			accessMode: 'permissions',
			matchMode: 'any-of',
			scopeMode: 'selected-env-plus-global',
			permissions: ['containers:list'],
			children: []
		};
		const scoped = user({
			permissionsByEnv: {},
			resourcePermissionsByEnv: {
				'2': [{ type: 'project', id: 'p1', permissions: ['containers:list'] }]
			}
		} as never);
		const scopedContext = context({
			currentUser: scoped,
			apiGeneration: 'v3',
			permissionsManifest: {
				resources: [],
				presets: [],
				accessSurfaces: [containersSurface]
			} as never
		});
		assert.equal(canAccessTab('containers', scopedContext), false);
		assert.equal(
			canAccessTab('containers', { ...scopedContext, allEnvironmentsPreview: true }),
			true
		);
		assert.equal(canAccessTab('containers', { ...scopedContext, activeEnvironmentID: '2' }), true);
	});
});
