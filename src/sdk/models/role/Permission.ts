export const Permission = {
	sudo: '*',

	Containers: {
		list: 'containers:list',
		read: 'containers:read',
		logs: 'containers:logs',
		edit: 'containers:edit',
		create: 'containers:create',
		start: 'containers:start',
		stop: 'containers:stop',
		restart: 'containers:restart',
		redeploy: 'containers:redeploy',
		delete: 'containers:delete',
		exec: 'containers:exec',
		autoUpdate: 'containers:autoupdate'
	},

	Projects: {
		list: 'projects:list',
		read: 'projects:read',
		logs: 'projects:logs',
		create: 'projects:create',
		update: 'projects:update',
		deploy: 'projects:deploy',
		down: 'projects:down',
		restart: 'projects:restart',
		delete: 'projects:delete',
		archive: 'projects:archive'
	},

	Images: {
		list: 'images:list',
		read: 'images:read',
		pull: 'images:pull',
		push: 'images:push',
		tag: 'images:tag',
		commit: 'images:commit',
		patch: 'images:patch',
		build: 'images:build',
		prune: 'images:prune',
		delete: 'images:delete',
		upload: 'images:upload'
	},

	Volumes: {
		list: 'volumes:list',
		read: 'volumes:read',
		create: 'volumes:create',
		delete: 'volumes:delete',
		prune: 'volumes:prune',
		browse: 'volumes:browse',
		upload: 'volumes:upload',
		backup: 'volumes:backup'
	},

	Networks: {
		list: 'networks:list',
		read: 'networks:read',
		create: 'networks:create',
		delete: 'networks:delete',
		prune: 'networks:prune'
	},

	Swarm: {
		read: 'swarm:read',
		initialize: 'swarm:init',
		join: 'swarm:join',
		leave: 'swarm:leave',
		spec: 'swarm:spec',
		nodes: 'swarm:nodes',
		services: 'swarm:services',
		servicesLogs: 'swarm:services:logs',
		stacks: 'swarm:stacks',
		configs: 'swarm:configs',
		secrets: 'swarm:secrets',
		unlock: 'swarm:unlock'
	},

	Podman: {
		read: 'podman:read',
		autoUpdate: 'podman:autoupdate',
		podsList: 'podman-pods:list',
		podsRead: 'podman-pods:read',
		podsDelete: 'podman-pods:delete',
		podsPrune: 'podman-pods:prune',
		podsStart: 'podman-pods:start',
		podsStop: 'podman-pods:stop',
		podsRestart: 'podman-pods:restart',
		podsPause: 'podman-pods:pause',
		podsKill: 'podman-pods:kill',
		quadletsList: 'podman-quadlets:list',
		quadletsRead: 'podman-quadlets:read',
		quadletsCreate: 'podman-quadlets:create',
		quadletsUpdate: 'podman-quadlets:update',
		quadletsDelete: 'podman-quadlets:delete',
		quadletsStart: 'podman-quadlets:start',
		quadletsStop: 'podman-quadlets:stop',
		quadletsRestart: 'podman-quadlets:restart',
		secretsList: 'podman-secrets:list',
		secretsCreate: 'podman-secrets:create',
		secretsUpdate: 'podman-secrets:update',
		secretsDelete: 'podman-secrets:delete',
		kubeRead: 'podman-kube:read',
		kubeCreate: 'podman-kube:create',
		kubeDelete: 'podman-kube:delete'
	},

	Users: {
		list: 'users:list',
		read: 'users:read',
		create: 'users:create',
		update: 'users:update',
		delete: 'users:delete'
	},

	Roles: {
		list: 'roles:list',
		read: 'roles:read'
	},

	ApiKeys: {
		list: 'apikeys:list',
		read: 'apikeys:read',
		create: 'apikeys:create',
		update: 'apikeys:update',
		delete: 'apikeys:delete'
	},

	Settings: {
		read: 'settings:read',
		write: 'settings:write'
	},

	EnvironmentSettings: {
		read: 'environment-settings:read',
		update: 'environment-settings:update'
	},

	Environments: {
		list: 'environments:list',
		read: 'environments:read',
		create: 'environments:create',
		update: 'environments:update',
		delete: 'environments:delete',
		pair: 'environments:pair',
		sync: 'environments:sync'
	},

	Registries: {
		list: 'registries:list',
		read: 'registries:read',
		create: 'registries:create',
		update: 'registries:update',
		delete: 'registries:delete',
		test: 'registries:test'
	},

	Templates: {
		list: 'templates:list',
		read: 'templates:read',
		create: 'templates:create',
		update: 'templates:update',
		delete: 'templates:delete'
	},

	Variables: {
		read: 'variables:read',
		create: 'variables:create',
		update: 'variables:update',
		delete: 'variables:delete',
		sync: 'variables:sync'
	},

	GitRepositories: {
		list: 'git-repositories:list',
		read: 'git-repositories:read',
		create: 'git-repositories:create',
		update: 'git-repositories:update',
		delete: 'git-repositories:delete',
		test: 'git-repositories:test',
		sync: 'git-repositories:sync'
	},

	GitOps: {
		list: 'gitops:list',
		read: 'gitops:read',
		create: 'gitops:create',
		update: 'gitops:update',
		delete: 'gitops:delete',
		sync: 'gitops:sync'
	},

	Webhooks: {
		list: 'webhooks:list',
		create: 'webhooks:create',
		update: 'webhooks:update',
		delete: 'webhooks:delete'
	},

	System: {
		read: 'system:read',
		prune: 'system:prune',
		upgrade: 'system:upgrade'
	},

	Vulnerabilities: {
		read: 'vulnerabilities:read',
		scan: 'vulnerabilities:scan',
		manage: 'vulnerabilities:manage'
	},

	ImageUpdates: {
		read: 'image-updates:read',
		check: 'image-updates:check',
		apply: 'image-updates:apply'
	},

	Events: {
		read: 'events:read',
		delete: 'events:delete'
	},

	Dashboard: {
		read: 'dashboard:read'
	},

	Jobs: {
		manage: 'jobs:manage'
	},

	Notifications: {
		manage: 'notifications:manage'
	},

	Customize: {
		manage: 'customize:manage'
	},

	BuildWorkspaces: {
		manage: 'build-workspaces:manage'
	}
} as const;

const v3PermissionNames: Readonly<Record<string, string>> = {
	'containers:edit': 'containers:update',
	'volumes:browse': 'volumes:read',
	'settings:write': 'settings:update',
	'swarm:spec': 'swarm:update',
	'swarm:nodes': 'swarm-nodes:update',
	'swarm:services': 'swarm-services:update',
	'swarm:services:logs': 'swarm-services:logs',
	'swarm:stacks': 'swarm-stacks:update',
	'swarm:configs': 'swarm-configs:create',
	'swarm:secrets': 'swarm-secrets:create',
	'system-backups:manage': 'system-backups:create',
	'events:read': 'events:list',
	'notifications:manage': 'notifications:update',
	'jobs:manage': 'jobs:update',
	'vulnerabilities:manage': 'vulnerabilities:update',
	'build-workspaces:manage': 'build-workspaces:create'
};

const legacyPermissionNames: Readonly<Record<string, string>> = {
	'containers:update': 'containers:edit',
	'volumes:browse': 'volumes:read',
	'settings:update': 'settings:write',
	'environment-settings:read': 'settings:read',
	'environment-settings:update': 'settings:write',
	'swarm:update': 'swarm:spec',
	'swarm-nodes:update': 'swarm:nodes',
	'swarm-nodes:delete': 'swarm:nodes',
	'swarm-nodes:promote': 'swarm:nodes',
	'swarm-nodes:demote': 'swarm:nodes',
	'swarm-services:create': 'swarm:services',
	'swarm-services:update': 'swarm:services',
	'swarm-services:delete': 'swarm:services',
	'swarm-services:logs': 'swarm:services:logs',
	'swarm-stacks:create': 'swarm:stacks',
	'swarm-stacks:update': 'swarm:stacks',
	'swarm-stacks:delete': 'swarm:stacks',
	'swarm-configs:create': 'swarm:configs',
	'swarm-configs:update': 'swarm:configs',
	'swarm-configs:delete': 'swarm:configs',
	'swarm-secrets:create': 'swarm:secrets',
	'swarm-secrets:update': 'swarm:secrets',
	'swarm-secrets:delete': 'swarm:secrets',
	'podman-pods:list': 'podman:read',
	'podman-pods:read': 'podman:read',
	'podman-pods:create': 'podman:pods',
	'podman-pods:delete': 'podman:pods',
	'podman-pods:prune': 'podman:pods',
	'podman-pods:start': 'podman:pods',
	'podman-pods:stop': 'podman:pods',
	'podman-pods:restart': 'podman:pods',
	'podman-pods:pause': 'podman:pods',
	'podman-pods:kill': 'podman:pods',
	'podman-quadlets:list': 'podman:read',
	'podman-quadlets:read': 'podman:read',
	'podman-quadlets:create': 'podman:quadlets',
	'podman-quadlets:update': 'podman:quadlets',
	'podman-quadlets:delete': 'podman:quadlets',
	'podman-quadlets:start': 'podman:quadlets:lifecycle',
	'podman-quadlets:stop': 'podman:quadlets:lifecycle',
	'podman-quadlets:restart': 'podman:quadlets:lifecycle',
	'podman-secrets:list': 'podman:read',
	'podman-secrets:read': 'podman:read',
	'podman-secrets:create': 'podman:secrets',
	'podman-secrets:update': 'podman:secrets',
	'podman-secrets:delete': 'podman:secrets',
	'podman-kube:read': 'podman:kube',
	'podman-kube:create': 'podman:kube',
	'podman-kube:delete': 'podman:kube',
	'system-backups:list': 'system-backups:read',
	'system-backups:create': 'system-backups:manage',
	'system-backups:update': 'system-backups:manage',
	'system-backups:delete': 'system-backups:manage',
	'system-backups:upload': 'system-backups:manage',
	'events:list': 'events:read',
	'variables:list': 'variables:read',
	'image-updates:list': 'image-updates:read',
	'image-updates:apply': 'image-updates:check',
	'vulnerabilities:list': 'vulnerabilities:read',
	'vulnerabilities:update': 'vulnerabilities:manage',
	'activities:list': 'activities:read',
	'notifications:list': 'notifications:manage',
	'notifications:read': 'notifications:manage',
	'notifications:update': 'notifications:manage',
	'notifications:delete': 'notifications:manage',
	'notifications:test': 'notifications:manage',
	'jobs:list': 'jobs:manage',
	'jobs:read': 'jobs:manage',
	'jobs:update': 'jobs:manage',
	'jobs:run': 'jobs:manage',
	'jobs:restart': 'jobs:manage',
	'jobs:retry': 'jobs:manage',
	'jobs:cancel': 'jobs:manage',
	'jobs:ack': 'jobs:manage',
	'build-workspaces:list': 'build-workspaces:manage',
	'build-workspaces:read': 'build-workspaces:manage',
	'build-workspaces:create': 'build-workspaces:manage',
	'build-workspaces:delete': 'build-workspaces:manage'
};

export type PermissionGeneration = 'legacy' | 'v3';

export function permissionForGeneration(
	permission: string,
	generation: PermissionGeneration | undefined
): string {
	if (generation === 'v3') return v3PermissionNames[permission] ?? permission;
	if (generation === 'legacy') return legacyPermissionNames[permission] ?? permission;
	return permission;
}
