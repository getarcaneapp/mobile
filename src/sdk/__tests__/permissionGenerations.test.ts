import { describe, expect, it } from 'vite-plus/test';
import { translateRouteForV3 } from '../client/v3Routes';
import { Activity } from '../models/activity/Activity';
import { Permission, permissionForGeneration } from '../models/role/Permission';
import { User } from '../models/user/User';

const legacyCatalogue = new Set(
	(
		'activities:cancel activities:delete activities:read apikeys:create apikeys:delete ' +
		'apikeys:list apikeys:read apikeys:update build-workspaces:manage containers:autoupdate ' +
		'containers:create containers:delete containers:edit containers:exec containers:kill ' +
		'containers:list containers:logs containers:pause containers:read containers:redeploy ' +
		'containers:restart containers:start containers:stop customize:manage dashboard:read ' +
		'diagnostics:read environments:create environments:delete environments:list ' +
		'environments:pair environments:read environments:sync environments:update events:delete ' +
		'events:read federated:create federated:delete federated:list federated:read ' +
		'federated:update git-repositories:create git-repositories:delete git-repositories:list ' +
		'git-repositories:read git-repositories:sync git-repositories:test ' +
		'git-repositories:update gitops:backup gitops:create gitops:delete gitops:lifecycle ' +
		'gitops:list gitops:read gitops:sync gitops:update image-updates:check ' +
		'image-updates:read images:build images:commit images:delete images:list images:patch ' +
		'images:prune images:pull images:push images:read images:tag images:upload jobs:manage ' +
		'networks:connect networks:create networks:delete networks:disconnect networks:list ' +
		'networks:prune networks:read notifications:manage podman:autoupdate podman:kube ' +
		'podman:pods podman:quadlets podman:quadlets:lifecycle podman:read podman:secrets ' +
		'projects:archive projects:create projects:delete projects:deploy projects:down ' +
		'projects:list projects:logs projects:read projects:restart projects:update ' +
		'registries:browse registries:create registries:delete registries:delete-tags ' +
		'registries:list registries:read registries:test registries:update roles:list roles:read ' +
		'settings:read settings:write swarm:configs swarm:init swarm:join swarm:leave ' +
		'swarm:nodes swarm:read swarm:secrets swarm:services swarm:services:logs swarm:spec ' +
		'swarm:stacks swarm:unlock system-backups:manage system-backups:read ' +
		'system-backups:recovery-key system-backups:restore system:prune system:read ' +
		'system:upgrade templates:create templates:delete templates:list templates:read ' +
		'templates:update users:create users:delete users:list users:read users:update ' +
		'variables:create variables:delete variables:read variables:sync variables:update ' +
		'volumes:backup volumes:create volumes:delete volumes:list volumes:prune volumes:read ' +
		'volumes:rename volumes:upload vulnerabilities:manage vulnerabilities:read ' +
		'vulnerabilities:scan webhooks:create webhooks:delete webhooks:list webhooks:update '
	)
		.trim()
		.split(' ')
);

const v3Catalogue = new Set(
	(
		'activities:cancel activities:delete activities:list activities:read apikeys:create ' +
		'apikeys:delete apikeys:list apikeys:read apikeys:update build-workspaces:create ' +
		'build-workspaces:delete build-workspaces:list build-workspaces:read ' +
		'containers:autoupdate containers:create containers:delete containers:exec ' +
		'containers:kill containers:list containers:logs containers:pause containers:read ' +
		'containers:redeploy containers:restart containers:start containers:stop ' +
		'containers:update diagnostics:profile diagnostics:read environment-settings:read ' +
		'environment-settings:update environments:create environments:delete environments:list ' +
		'environments:pair environments:read environments:restart environments:sync ' +
		'environments:update events:delete events:list federated:create federated:delete ' +
		'federated:list federated:read federated:update git-repositories:create ' +
		'git-repositories:delete git-repositories:list git-repositories:read ' +
		'git-repositories:sync git-repositories:test git-repositories:update gitops:backup ' +
		'gitops:bidirectional gitops:create gitops:delete gitops:lifecycle gitops:list ' +
		'gitops:read gitops:sync gitops:update groups:list groups:read image-updates:apply ' +
		'image-updates:check image-updates:list image-updates:read images:build images:commit ' +
		'images:delete images:list images:patch images:prune images:pull images:push images:read ' +
		'images:tag images:upload jobs:ack jobs:cancel jobs:list jobs:read jobs:restart ' +
		'jobs:retry jobs:run jobs:update networks:connect networks:create networks:delete ' +
		'networks:disconnect networks:list networks:prune networks:read notifications:delete ' +
		'notifications:list notifications:read notifications:test notifications:update ' +
		'podman-kube:create podman-kube:delete podman-kube:read podman-pods:create ' +
		'podman-pods:delete podman-pods:kill podman-pods:list podman-pods:pause ' +
		'podman-pods:prune podman-pods:read podman-pods:restart podman-pods:start ' +
		'podman-pods:stop podman-quadlets:create podman-quadlets:delete podman-quadlets:list ' +
		'podman-quadlets:read podman-quadlets:restart podman-quadlets:start podman-quadlets:stop ' +
		'podman-quadlets:update podman-secrets:create podman-secrets:delete podman-secrets:list ' +
		'podman-secrets:read podman-secrets:update podman:autoupdate podman:read ' +
		'projects:archive projects:backup projects:create projects:delete projects:deploy ' +
		'projects:down projects:export projects:jobs:run projects:list projects:logs ' +
		'projects:read projects:restart projects:restore projects:update registries:browse ' +
		'registries:create registries:delete registries:delete-tags registries:list ' +
		'registries:read registries:test registries:update roles:list roles:read settings:read ' +
		'settings:update swarm-configs:create swarm-configs:delete swarm-configs:list ' +
		'swarm-configs:read swarm-configs:update swarm-nodes:delete swarm-nodes:demote ' +
		'swarm-nodes:list swarm-nodes:promote swarm-nodes:read swarm-nodes:update ' +
		'swarm-secrets:create swarm-secrets:delete swarm-secrets:list swarm-secrets:read ' +
		'swarm-secrets:update swarm-services:create swarm-services:delete swarm-services:list ' +
		'swarm-services:logs swarm-services:read swarm-services:update swarm-stacks:create ' +
		'swarm-stacks:delete swarm-stacks:list swarm-stacks:read swarm-stacks:update swarm:init ' +
		'swarm:join swarm:leave swarm:read swarm:unlock swarm:update system-backups:create ' +
		'system-backups:delete system-backups:list system-backups:read ' +
		'system-backups:recovery-key system-backups:restore system-backups:update ' +
		'system-backups:upload system:prune system:read system:upgrade templates:create ' +
		'templates:delete templates:list templates:read templates:update users:create ' +
		'users:delete users:list users:read users:update variables:create variables:delete ' +
		'variables:list variables:read variables:sync variables:update volumes:backup ' +
		'volumes:create volumes:delete volumes:list volumes:prune volumes:read volumes:rename ' +
		'volumes:upload vulnerabilities:list vulnerabilities:read vulnerabilities:scan ' +
		'vulnerabilities:update webhooks:create webhooks:delete webhooks:list webhooks:update '
	)
		.trim()
		.split(' ')
);

const retiredOnV3 = new Set(['dashboard:read', 'customize:manage']);

function appPermissions(): string[] {
	const out: string[] = [];
	for (const group of Object.values(Permission)) {
		if (typeof group === 'string') continue;
		out.push(...Object.values(group));
	}
	return out;
}

function user(raw: Record<string, unknown>): User {
	return User.decode({ id: 'u1', username: 'member', ...raw });
}

describe('permission names per generation', () => {
	it('maps every app permission to a name the v3 backend knows', () => {
		const missing = appPermissions().filter(
			(name) => !retiredOnV3.has(name) && !v3Catalogue.has(permissionForGeneration(name, 'v3'))
		);
		expect(missing).toEqual([]);
	});

	it('maps every app permission to a name the v2 backend knows', () => {
		const missing = appPermissions().filter(
			(name) => !legacyCatalogue.has(permissionForGeneration(name, 'legacy'))
		);
		expect(missing).toEqual([]);
	});

	it('accepts renamed v3 grants for legacy checks', () => {
		const member = user({
			permissionsByEnv: {
				e1: [
					'containers:update',
					'swarm-services:update',
					'swarm-nodes:update',
					'environment-settings:update'
				]
			}
		});
		expect(User.hasPermission(member, 'containers:edit', 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(member, Permission.Swarm.services, 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(member, Permission.Swarm.nodes, 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(member, Permission.EnvironmentSettings.update, 'e1', 'v3')).toBe(
			true
		);
		expect(User.hasPermission(member, Permission.Swarm.servicesLogs, 'e1', 'v3')).toBe(false);
		expect(User.hasPermission(member, 'containers:edit', 'e2', 'v3')).toBe(false);
	});

	it('keeps v2 checks on v2 names', () => {
		const member = user({ permissionsByEnv: { e1: ['settings:read', 'settings:write'] } });
		expect(User.hasPermission(member, Permission.EnvironmentSettings.read, 'e1', 'legacy')).toBe(
			true
		);
		expect(User.hasPermission(member, Permission.EnvironmentSettings.update, 'e1', 'legacy')).toBe(
			true
		);
		expect(User.hasPermission(member, 'containers:edit', 'e1', 'legacy')).toBe(false);
	});

	it('does not treat global settings access as environment settings access on v3', () => {
		const member = user({ permissionsByEnv: { global: ['settings:read', 'settings:update'] } });
		expect(User.hasPermission(member, Permission.EnvironmentSettings.read, 'e1', 'v3')).toBe(false);
		expect(User.hasPermission(member, Permission.Settings.write, undefined, 'v3')).toBe(true);
	});
});

describe('resource-scoped access', () => {
	const member = user({
		permissionsByEnv: { e1: [] },
		resourcePermissionsByEnv: {
			e1: [{ type: 'project', id: 'p1', permissions: ['containers:list', 'containers:update'] }]
		},
		roleAssignments: [
			{ roleId: 'role_viewer', environmentId: 'e1', source: 'manual' },
			{
				roleId: 'role_admin',
				environmentId: 'e1',
				resourceType: 'project',
				resourceId: 'p1',
				source: 'manual'
			}
		]
	});

	it('decodes resource grants and allows route entry for granted actions', () => {
		expect(member.resourcePermissionsByEnv?.e1?.[0]?.id).toBe('p1');
		expect(User.hasPermission(member, Permission.Containers.list, 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(member, Permission.Containers.list, 'e2', 'v3')).toBe(false);
		expect(User.hasPermission(member, 'containers:edit', 'e1', 'v3')).toBe(true);
		expect(User.hasPermission(member, Permission.Containers.delete, 'e1', 'v3')).toBe(false);
	});

	it('keeps resource-scoped role assignments out of the role list', () => {
		expect(member.roles).toEqual(['role_viewer']);
		expect(member.roleAssignments?.[1]).toMatchObject({
			resourceType: 'project',
			resourceId: 'p1'
		});
	});
});

describe('v3 compatibility leftovers', () => {
	it('posts deployment snippet requests on v3', () => {
		const translated = translateRouteForV3({
			method: 'GET',
			path: 'environments/e1/deployment',
			query: []
		});
		expect(`${translated.method} ${translated.path}`).toBe('POST agents/e1/deployment');
	});

	it('decodes activities without a step or latest message', () => {
		const activity = Activity.decode({
			id: 'a1',
			environmentId: '0',
			type: 'image_pull',
			status: 'running',
			startedAt: '2026-01-01T00:00:00Z',
			createdAt: '2026-01-01T00:00:00Z'
		});
		expect(activity.step).toBe('');
		expect(activity.latestMessage).toBe('');
	});
});
