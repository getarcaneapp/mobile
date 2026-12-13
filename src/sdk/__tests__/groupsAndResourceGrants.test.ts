import { describe, expect, it } from 'vite-plus/test';

import { translateRouteForV3 } from '../client/v3Routes';
import { Group } from '../models/group/Group';
import { AccessSurface, PermissionsManifest } from '../models/role/PermissionsManifest';
import { ResourceScopeType } from '../models/role/ResourceScope';
import { User } from '../models/user/User';

function user(raw: Record<string, unknown>): User {
	return User.decode({ id: 'u1', username: 'member', ...raw });
}

const projectMember = user({
	permissionsByEnv: { global: [], e1: [] },
	resourcePermissionsByEnv: {
		e1: [
			{
				type: 'project',
				id: 'p1',
				permissions: ['projects:read', 'projects:deploy', 'containers:restart', 'images:push']
			},
			{ type: 'image', id: 'nginx', permissions: ['images:delete'] }
		]
	}
});

describe('resource scope types', () => {
	it('mirrors the server permission to resource type table', () => {
		expect(ResourceScopeType.forPermission('containers:restart')).toEqual(['container', 'project']);
		expect(ResourceScopeType.forPermission('images:push')).toEqual(['image']);
		expect(ResourceScopeType.forPermission('projects:create')).toEqual([]);
		expect(ResourceScopeType.forPermission('volumes:prune')).toEqual([]);
		expect(ResourceScopeType.isResourceTargetable('gitops:sync')).toBe(true);
		expect(ResourceScopeType.label('gitops')).toBe('GitOps Sync');
	});
});

describe('resource-scoped permission checks', () => {
	it('allows route entry when any grant of a matching type carries the permission', () => {
		expect(User.hasPermission(projectMember, 'projects:deploy', 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(projectMember, 'containers:restart', 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(projectMember, 'images:delete', 'e1', 'v3')).toBe(true);
	});

	it('ignores grants whose resource type cannot authorize the permission', () => {
		expect(User.hasPermission(projectMember, 'images:push', 'e1', 'v3')).toBe(false);
	});

	it('never grants collection-wide or global permissions from resource grants', () => {
		expect(User.hasPermission(projectMember, 'projects:create', 'e1', 'v3')).toBe(false);
		expect(User.hasPermission(projectMember, 'projects:deploy', undefined, 'v3')).toBe(false);
		expect(User.hasPermission(projectMember, 'projects:deploy', 'global', 'v3')).toBe(false);
		expect(User.hasPermission(projectMember, 'projects:deploy', 'e2', 'v3')).toBe(false);
	});

	it('checks exact resources', () => {
		const project = { type: 'project', id: 'p1' };
		expect(User.hasResourcePermission(projectMember, 'projects:deploy', 'e1', [project])).toBe(
			true
		);
		expect(
			User.hasResourcePermission(projectMember, 'projects:deploy', 'e1', [
				{ type: 'project', id: 'p2' }
			])
		).toBe(false);
		expect(
			User.hasResourcePermission(projectMember, 'containers:restart', 'e1', [
				{ type: 'container', id: 'c1' },
				project
			])
		).toBe(true);
		expect(User.hasResourcePermission(projectMember, 'images:push', 'e1', [project])).toBe(false);
	});

	it('lets environment-wide grants pass exact resource checks', () => {
		const deployer = user({ permissionsByEnv: { e1: ['projects:deploy'] } });
		expect(
			User.hasResourcePermission(deployer, 'projects:deploy', 'e1', [{ type: 'project', id: 'x' }])
		).toBe(true);
	});

	it('finds permissions in any scope, including resource grants', () => {
		expect(User.hasPermissionInAnyScope(projectMember, 'containers:restart')).toBe(true);
		expect(User.hasPermissionInAnyScope(projectMember, 'images:push')).toBe(false);
		expect(User.hasPermissionInAnyScope(projectMember, 'users:list')).toBe(false);
	});

	it('lists environments reachable through role or resource grants', () => {
		const mixed = user({
			permissionsByEnv: { global: ['users:list'], e2: ['containers:list'], e3: [] },
			resourcePermissionsByEnv: { e1: [{ type: 'project', id: 'p1', permissions: ['x:y'] }] }
		});
		expect(User.accessibleEnvironmentIDs(mixed).sort()).toEqual(['e1', 'e2']);
	});

	it('evaluates any-effective-scope surfaces with resource grants', () => {
		const manifest = PermissionsManifest.make({
			resources: [],
			accessSurfaces: [
				AccessSurface.make({
					id: 'route.containers',
					kind: 'route',
					label: 'Containers',
					accessMode: 'permissions',
					matchMode: 'any-of',
					scopeMode: 'any-effective-scope',
					permissions: ['containers:restart']
				})
			]
		});
		expect(PermissionsManifest.canAccessSurface(manifest, 'route.containers', projectMember)).toBe(
			true
		);
	});
});

describe('groups', () => {
	it('decodes user group memberships and LDAP identity', () => {
		const member = user({
			ldapId: 'abc',
			disabled: false,
			groups: [{ id: 'g1', name: 'Platform', source: 'ldap' }],
			roleAssignments: [{ roleId: 'role_viewer', roleName: 'Viewer', source: 'ldap' }]
		});
		expect(member.groups).toEqual([{ id: 'g1', name: 'Platform', source: 'ldap' }]);
		expect(User.isLdapManaged(member)).toBe(true);
		expect(member.roleAssignments?.[0]?.roleName).toBe('Viewer');
		expect(User.isLdapManaged(user({}))).toBe(false);
	});

	it('trusts the server admin flag for admin access inherited from groups', () => {
		const inherited = user({
			isGlobalAdmin: true,
			permissionsByEnv: { global: ['*'] },
			roleAssignments: [],
			groups: [{ id: 'g1', name: 'Admins', source: 'manual' }]
		});
		expect(User.isGlobalAdmin(inherited)).toBe(true);
		expect(User.hasPermission(inherited, 'users:delete')).toBe(true);
	});

	it('decodes groups with missing counts', () => {
		const group = Group.decode({ id: 'g1', name: 'Ops', createdAt: '2026-01-01T00:00:00Z' });
		expect(group).toMatchObject({ id: 'g1', memberCount: 0, roleAssignmentCount: 0 });
	});

	it('detects group support from the permissions manifest', () => {
		expect(Group.isSupported(undefined)).toBe(false);
		expect(Group.isSupported(PermissionsManifest.make({ resources: [] }))).toBe(false);
		expect(
			Group.isSupported(
				PermissionsManifest.make({
					resources: [{ key: 'groups', label: 'Groups', scope: 'global', actions: [] }]
				})
			)
		).toBe(true);
	});

	it('leaves group routes untouched on v3', () => {
		for (const [method, path] of [
			['GET', 'groups'],
			['PATCH', 'groups/g1'],
			['PUT', 'groups/g1/members'],
			['PUT', 'groups/g1/roles'],
			['GET', 'groups/idp-mappings'],
			['POST', 'ldap/sync']
		] as const) {
			const translated = translateRouteForV3({ method, path, query: [] });
			expect(`${translated.method} ${translated.path}`).toBe(`${method} ${path}`);
		}
	});
});
