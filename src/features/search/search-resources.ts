import { withoutPrefix } from '@/core/text';
import { systemImage, type AppTab } from '@/core/app-tab';
import type { ResourceSearchResult } from '@/sdk/models/search/ResourceSearch';

export type SearchRoute = { path: string; params: Record<string, string | undefined> };

type ResourceKind = {
	title: string;
	tabs: readonly [AppTab, ...AppTab[]];
	symbol?: string;
	route: (result: ResourceSearchResult, available: ReadonlySet<AppTab>) => SearchRoute | undefined;
};

const seg = encodeURIComponent;

const env = (result: ResourceSearchResult) => ({ envID: result.environmentId });

const page = (tab: AppTab) => (result: ResourceSearchResult) => ({
	path: tab,
	params: result.environmentId ? env(result) : {}
});

function backupRoute(
	result: ResourceSearchResult,
	available: ReadonlySet<AppTab>
): SearchRoute | undefined {
	if (result.targetId && result.targetType === 'project' && available.has('projects'))
		return { path: `project/${seg(result.targetId)}/backups`, params: env(result) };
	if (result.targetId && result.targetType === 'volume' && available.has('volumes'))
		return { path: `volume/${seg(result.targetId)}/backups`, params: env(result) };
	return available.has('systemBackups') ? { path: 'systemBackups', params: {} } : undefined;
}

export const resourceKinds: Record<string, ResourceKind> = {
	container: {
		title: 'Containers',
		tabs: ['containers'],
		route: (r) => ({ path: `container/${seg(r.id)}`, params: env(r) })
	},
	project: {
		title: 'Projects',
		tabs: ['projects'],
		route: (r) => ({ path: `project/${seg(r.id)}`, params: { ...env(r), name: r.name } })
	},
	image: {
		title: 'Images',
		tabs: ['images'],
		route: (r) => ({ path: `image/${seg(r.id)}`, params: env(r) })
	},
	volume: {
		title: 'Volumes',
		tabs: ['volumes'],
		route: (r) => ({ path: `volume/${seg(r.id)}`, params: env(r) })
	},
	network: {
		title: 'Networks',
		tabs: ['networks'],
		route: (r) => ({ path: `network/${seg(r.id)}`, params: env(r) })
	},
	backup: {
		title: 'Backups',
		tabs: ['projects', 'volumes', 'systemBackups'],
		symbol: 'externaldrive.badge.timemachine',
		route: backupRoute
	},
	'gitops-sync': {
		title: 'GitOps',
		tabs: ['gitOps'],
		route: (r) => ({ path: 'settings/customize/gitops-sync', params: { id: r.id, ...env(r) } })
	},
	webhook: { title: 'Webhooks', tabs: ['webhooks'], route: page('webhooks') },
	'swarm-service': {
		title: 'Swarm Services',
		tabs: ['swarm'],
		route: (r) => ({ path: `swarm-service/${seg(r.id)}`, params: env(r) })
	},
	'swarm-stack': {
		title: 'Swarm Stacks',
		tabs: ['swarm'],
		route: (r) => ({ path: `swarm-stack/${seg(r.name)}`, params: env(r) })
	},
	'swarm-node': {
		title: 'Swarm Nodes',
		tabs: ['swarm'],
		symbol: 'server.rack',
		route: (r) => ({ path: 'swarm-nodes', params: env(r) })
	},
	'swarm-config': {
		title: 'Swarm Configs',
		tabs: ['swarm'],
		symbol: 'doc.text.fill',
		route: (r) => ({ path: 'swarm-kv', params: { ...env(r), kind: 'config' } })
	},
	'swarm-secret': {
		title: 'Swarm Secrets',
		tabs: ['swarm'],
		symbol: 'lock.fill',
		route: (r) => ({ path: 'swarm-kv', params: { ...env(r), kind: 'secret' } })
	},
	'podman-pod': {
		title: 'Podman Pods',
		tabs: ['podman'],
		route: (r) => ({ path: `podman-pod/${seg(r.id)}`, params: { ...env(r), name: r.name } })
	},
	'podman-quadlet': {
		title: 'Podman Quadlets',
		tabs: ['podman'],
		symbol: 'doc.text.fill',
		route: (r) => ({ path: `podman-quadlet/${seg(r.name)}`, params: env(r) })
	},
	'podman-secret': {
		title: 'Podman Secrets',
		tabs: ['podman'],
		symbol: 'lock.fill',
		route: (r) => ({ path: 'podman-secrets', params: env(r) })
	},
	template: { title: 'Templates', tabs: ['templateRegistries'], route: page('templateRegistries') },
	registry: {
		title: 'Container Registries',
		tabs: ['containerRegistries'],
		route: page('containerRegistries')
	},
	'git-repository': {
		title: 'Git Repositories',
		tabs: ['gitRepositories'],
		route: page('gitRepositories')
	},
	variable: { title: 'Variables', tabs: ['variables'], route: page('variables') },
	agent: {
		title: 'Environments',
		tabs: ['dashboard'],
		symbol: 'server.rack',
		route: (r) => ({ path: `environment/${seg(r.id)}`, params: { id: r.id, name: r.name } })
	},
	's3-destination': {
		title: 'S3 Destinations',
		tabs: ['systemBackups'],
		symbol: 'cloud.fill',
		route: () => ({ path: 'settings/backups/s3', params: {} })
	},
	user: { title: 'Users', tabs: ['users'], route: page('users') },
	group: {
		title: 'Groups',
		tabs: ['groups'],
		route: (r) => ({ path: 'settings/rbac/group', params: { id: r.id } })
	},
	role: { title: 'Roles', tabs: ['roles'], route: page('roles') },
	'api-key': { title: 'API Keys', tabs: ['apiKeys'], route: page('apiKeys') }
};

export function searchableResourceTypes(available: ReadonlySet<AppTab>): string[] {
	return Object.entries(resourceKinds).flatMap(([type, kind]) =>
		kind.tabs.some((tab) => available.has(tab)) ? [type] : []
	);
}

export function resourceSymbol(type: string): string {
	const kind = resourceKinds[type];
	if (!kind) return 'magnifyingglass';
	return kind.symbol ?? systemImage[kind.tabs[0]];
}

export function resourceName(result: ResourceSearchResult): string {
	return result.name || withoutPrefix(result.id, 'sha256:').slice(0, 12);
}

export type SearchTarget = { kind: 'page'; tab: AppTab } | { kind: 'route'; route: SearchRoute };

export type SearchItem = {
	id: string;
	title: string;
	subtitle?: string;
	symbol: string;
	tab: AppTab;
	target: SearchTarget;
};

export type SearchSection = { id: string; title: string; items: SearchItem[] };

export function groupResults(
	results: readonly ResourceSearchResult[],
	available: ReadonlySet<AppTab>,
	environmentName: (id: string) => string | undefined
): SearchSection[] {
	return Object.entries(resourceKinds).flatMap(([type, kind]) => {
		const destination = kind.tabs.find((tab) => available.has(tab));
		if (destination === undefined) return [];
		const seen = new Set<string>();
		const items = results.flatMap((result): SearchItem[] => {
			if (result.type !== type) return [];
			const id = `${type}:${result.environmentId ?? ''}:${result.id}`;
			if (seen.has(id)) return [];
			seen.add(id);
			const route = kind.route(result, available);
			if (!route) return [];
			const environment = result.environmentId
				? (environmentName(result.environmentId) ?? result.environmentId)
				: undefined;
			return [
				{
					id,
					title: resourceName(result),
					subtitle: [environment, result.detail].filter(Boolean).join(' · ') || undefined,
					symbol: resourceSymbol(type),
					tab: destination,
					target: { kind: 'route', route }
				}
			];
		});
		return items.length > 0 ? [{ id: type, title: kind.title, items }] : [];
	});
}
