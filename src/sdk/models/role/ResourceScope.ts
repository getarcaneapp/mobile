export type ResourceScopeType =
	| 'project'
	| 'container'
	| 'volume'
	| 'network'
	| 'image'
	| 'gitops'
	| (string & {});

const projectPermissions = [
	'projects:list',
	'projects:read',
	'projects:logs',
	'projects:update',
	'projects:deploy',
	'projects:jobs:run',
	'projects:backup',
	'projects:restore',
	'projects:down',
	'projects:restart',
	'projects:delete',
	'projects:archive',
	'projects:export'
];

const containerPermissions = [
	'containers:list',
	'containers:read',
	'containers:logs',
	'containers:start',
	'containers:stop',
	'containers:restart',
	'containers:redeploy',
	'containers:update',
	'containers:kill',
	'containers:pause',
	'containers:delete',
	'containers:exec',
	'containers:autoupdate'
];

const volumePermissions = [
	'volumes:list',
	'volumes:read',
	'volumes:rename',
	'volumes:delete',
	'volumes:upload',
	'volumes:backup'
];

const networkPermissions = [
	'networks:list',
	'networks:read',
	'networks:delete',
	'networks:connect',
	'networks:disconnect'
];

const imageBrowsePermissions = ['images:list', 'images:read'];

const imageMutationPermissions = [
	'images:push',
	'images:tag',
	'images:commit',
	'images:delete',
	'images:patch'
];

const gitOpsPermissions = [
	'gitops:list',
	'gitops:read',
	'gitops:update',
	'gitops:delete',
	'gitops:sync',
	'gitops:backup',
	'gitops:bidirectional',
	'gitops:lifecycle'
];

function entries(
	permissions: readonly string[],
	types: readonly ResourceScopeType[]
): [string, readonly ResourceScopeType[]][] {
	return permissions.map((permission) => [permission, types]);
}

const resourceTypesByPermission: ReadonlyMap<string, readonly ResourceScopeType[]> = new Map([
	...entries(projectPermissions, ['project']),
	...entries(containerPermissions, ['container', 'project']),
	...entries(volumePermissions, ['volume', 'project']),
	...entries(networkPermissions, ['network', 'project']),
	...entries(imageBrowsePermissions, ['image', 'project']),
	...entries(imageMutationPermissions, ['image']),
	...entries(gitOpsPermissions, ['gitops', 'project'])
]);

const noResourceTypes: readonly ResourceScopeType[] = [];

export const ResourceScopeType = {
	project: 'project',
	container: 'container',
	volume: 'volume',
	network: 'network',
	image: 'image',
	gitops: 'gitops',
	knownCases: ['project', 'container', 'volume', 'network', 'image', 'gitops'] as const,

	isKnown(this: void, value: string): boolean {
		return (ResourceScopeType.knownCases as readonly string[]).includes(value);
	},

	label(this: void, value: string): string {
		switch (value) {
			case 'project':
				return 'Project';
			case 'container':
				return 'Container';
			case 'volume':
				return 'Volume';
			case 'network':
				return 'Network';
			case 'image':
				return 'Image';
			case 'gitops':
				return 'GitOps Sync';
			default:
				return value;
		}
	},

	forPermission(this: void, permission: string): readonly ResourceScopeType[] {
		return resourceTypesByPermission.get(permission) ?? noResourceTypes;
	},

	isResourceTargetable(this: void, permission: string): boolean {
		return resourceTypesByPermission.has(permission);
	}
} as const;
