import { fillPath, matchPath, pathTemplate, type PathTemplate } from './pathTemplate';
import { trimLeadingSlashes, trimSlashes } from './slashes';
import type { QueryItem } from './url';

export interface APIRoute {
	method: string;
	path: string;
	query: QueryItem[];
}

interface RouteOptions {
	method?: string;
	action?: string;
	global?: boolean;
}

interface RouteTarget extends RouteOptions {
	path: string;
}

interface RouteRule {
	method: string;
	from: PathTemplate;
	to: PathTemplate;
	options: RouteOptions;
}

const ANY = '*';
const PATCH: RouteOptions = { method: 'PATCH' };

function rule(method: string, from: string, to: string, options: RouteOptions = {}): RouteRule {
	return { method, from: pathTemplate(from), to: pathTemplate(to), options };
}

const ACTION_ALIASES: Record<string, string> = {
	'restore-files': 'restorefiles',
	'start-all': 'startall',
	'start-stopped': 'startstopped',
	'stop-all': 'stopall',
	'update-services': 'updateservices'
};

const GLOBAL_RULES: readonly RouteRule[] = [
	rule('GET', 'app-version', 'app/version'),
	rule(ANY, 'app-images/+', 'app/images/+'),
	rule(ANY, 'edge-mtls/ca', 'agent/mtls/ca'),
	rule('POST', 'auth/sessions/logout-all', 'auth/sessions', { method: 'DELETE' }),
	rule('POST', 'auth/me/mfa/recovery-codes/regenerate', 'auth/me/mfa/recovery', {
		action: 'regenerate'
	}),
	rule('PUT', 'auth/me/profile', 'auth/me/profile', PATCH),
	rule('PUT', 'auth/me/passkeys/:id', 'auth/me/passkeys/:id', PATCH),
	rule(ANY, 'auth/me/api-keys/*', 'auth/me/apikeys/*'),
	rule('PUT', 'api-keys/:id', 'apikeys/:id', PATCH),
	rule(ANY, 'api-keys/*', 'apikeys/*'),
	rule('POST', 'apns/pairing-token', 'apns/pairing'),
	rule('POST', 'apns/devices/:id/test', 'apns/devices/:id', { action: 'test' }),
	rule('GET', 'backups/s3/:id/in-use', 'backups/s3/:id/usage'),
	rule('POST', 'backups/s3/:id/test', 'backups/s3/:id', { action: 'test' }),
	rule('PUT', 'backups/s3/:id', 'backups/s3/:id', PATCH),
	rule('POST', 'backups/recovery-key/generate', 'backups/recovery/key', { action: 'generate' }),
	rule('POST', 'backups/recovery-key/verify', 'backups/recovery/key/verify'),
	rule(ANY, 'backups/recovery-key', 'backups/recovery/key'),
	rule('POST', 'backups/:id/:action(restore|restore-files)', 'environments/0/backups/:id'),
	rule('POST', 'backups/:id/files/browse', 'environments/0/backups/:id/files/browse'),
	rule('POST', 'backups/:id/upload', 'environments/0/backups/:id/upload'),
	rule('DELETE', 'backups/:id', 'environments/0/backups/:id'),
	rule('GET', 'container-registries/pull-usage', 'registries/usage'),
	rule('POST', 'container-registries/:id/test', 'registries/:id', { action: 'test' }),
	rule('PUT', 'container-registries/:id', 'registries/:id', PATCH),
	rule(ANY, 'container-registries/*', 'registries/*'),
	rule('POST', 'customize/git-repositories/:id/test', 'gitops/repositories/:id', {
		action: 'test'
	}),
	rule('PUT', 'customize/git-repositories/:id', 'gitops/repositories/:id', PATCH),
	rule(ANY, 'customize/git-repositories/*', 'gitops/repositories/*'),
	rule('POST', 'git-repositories/sync', 'git/repositories/sync'),
	rule('PUT', 'federated-credentials/:id', 'federated/credentials/:id', PATCH),
	rule(ANY, 'federated-credentials/*', 'federated/credentials/*'),
	rule('PUT', 'oidc/role-mappings/:id', 'oidc/mappings/:id', PATCH),
	rule(ANY, 'oidc/role-mappings/*', 'oidc/mappings/*'),
	rule('GET', 'roles/available-permissions', 'roles/permissions'),
	rule('PUT', 'roles/:id', 'roles/:id', PATCH),
	rule('GET', 'swarm/node-identity', 'swarm/identity'),
	rule('POST', 'templates/:id/download', 'templates/:id', { action: 'download' }),
	rule('PUT', 'templates/registries/:id', 'templates/registries/:id', PATCH),
	rule('PUT', 'templates/:id', 'templates/:id', PATCH),
	rule(ANY, 'users/:id/role-assignments', 'users/:id/roles'),
	rule('PUT', 'users/:id', 'users/:id', PATCH),
	rule('GET', 'variables/sync-status', 'variables/sync'),
	rule('PUT', 'variables/:id', 'variables/:id', PATCH),
	rule('PUT', 'environments/:id', 'environments/:id', PATCH)
];

const ENVIRONMENT_RULES: readonly RouteRule[] = [
	rule('POST', 'activities/:id/cancel', 'activities/:id', { action: 'cancel' }),
	rule('GET', 'deployment', 'deployment', { method: 'POST' }),
	rule('POST', 'containers/generate-compose', 'containers/compose'),
	rule('POST', 'containers/:id/:action(start|stop|restart|kill|pause|unpause)', 'containers/:id'),
	rule('GET', 'containers/:id/edit-config', 'containers/:id/config'),
	rule('POST', 'containers/:id/edit', 'containers/:id/config', { method: 'PUT' }),
	rule('PUT', 'containers/:id/auto-update', 'containers/:id/autoupdate'),
	rule('POST', 'gitops-syncs/:id/sync', 'gitops/syncs/:id', { action: 'sync' }),
	rule('PUT', 'gitops-syncs/:id', 'gitops/syncs/:id', PATCH),
	rule(ANY, 'gitops-syncs/*', 'gitops/syncs/*'),
	rule('POST', 'image-updates/check-all', 'images/updates/check', { action: 'all' }),
	rule('POST', 'image-updates/check-batch', 'images/updates/check', { action: 'batch' }),
	rule('GET', 'image-updates/by-refs', 'images/updates/refs'),
	rule(ANY, 'image-updates/:view(check|summary)/*', 'images/updates/:view/*'),
	rule('GET', 'images/patch-targets', 'images/patches/targets'),
	rule('GET', 'job-schedules', 'jobs/schedules'),
	rule('PUT', 'job-schedules', 'jobs/schedules', PATCH),
	rule('POST', 'jobs/:id/:action(run|restart)', 'jobs/:id'),
	rule('POST', 'jobs/:id/runs/:run/:action(cancel|retry|ack)', 'jobs/:id/runs/:run'),
	rule('POST', 'networks/:id/:action(connect|disconnect)', 'networks/:id'),
	rule('POST', 'notifications/test/:provider', 'notifications/settings/:provider', {
		action: 'test',
		global: true
	}),
	rule(ANY, 'notifications/settings/*', 'notifications/settings/*', { global: true }),
	rule('POST', 'podman/pods/:id/:action(start|stop|restart|pause|unpause|kill)', 'podman/pods/:id'),
	rule('POST', 'podman/quadlets/:id/:action(start|stop|restart)', 'podman/quadlets/:id'),
	rule('DELETE', 'projects/:id/destroy', 'projects/:id'),
	rule('POST', 'projects/:id/:action(up|redeploy|pull)', 'projects/:id/deploy'),
	rule(
		'POST',
		'projects/:id/:action(down|restart|archive|unarchive|update-services)',
		'projects/:id'
	),
	rule('PUT', 'projects/:id', 'projects/:id', PATCH),
	rule('PUT', 'projects/:id/workspace', 'projects/:id/workspace', PATCH),
	rule('PUT', 'settings', 'settings', PATCH),
	rule('GET', 'swarm/join-candidates', 'swarm/join/candidates'),
	rule('GET', 'swarm/join-tokens', 'swarm/join/tokens'),
	rule('POST', 'swarm/join-tokens/rotate', 'swarm/join/tokens', { action: 'rotate' }),
	rule('POST', 'swarm/join-environments', 'swarm/join/agents'),
	rule('GET', 'swarm/unlock-key', 'swarm/unlock/key'),
	rule('POST', 'swarm/nodes/:id/:action(promote|demote)', 'swarm/nodes/:id'),
	rule('POST', 'swarm/services/:id/:action(rollback|force-update)', 'swarm/services/:id'),
	rule('POST', 'swarm/services/:id/scale', 'swarm/services/:id', PATCH),
	rule('PUT', 'swarm/stacks/:id/source', 'swarm/stacks/:id/source', PATCH),
	rule('POST', 'system/containers/:action(start-all|start-stopped|stop-all)', 'system/containers'),
	rule('POST', 'system/upgrade/all', 'system/upgrade/jobs'),
	rule('GET', 'system/upgrade/all/status', 'system/upgrade/jobs/current'),
	rule('GET', 'volumes/backups/:id/has-path', 'volumes/backups/:id/files/exists'),
	rule(ANY, 'volumes/:id/backup-policy', 'volumes/:id/backups/policy'),
	rule(
		'POST',
		'volumes/:id/backups/:backup/:action(restore|restore-files)',
		'volumes/:id/backups/:backup'
	),
	rule('PUT', 'volumes/:id/workspace', 'volumes/:id/workspace', PATCH),
	rule('GET', 'vulnerabilities/image-options', 'vulnerabilities/images'),
	rule('GET', 'vulnerabilities/scanner-status', 'vulnerabilities/scanner'),
	rule('POST', 'vulnerabilities/:action(ignore|unignore)/bulk', 'vulnerabilities/ignored/bulk'),
	rule('POST', 'vulnerabilities/ignore', 'vulnerabilities/ignored'),
	rule('DELETE', 'vulnerabilities/ignore/:id', 'vulnerabilities/ignored/:id')
];

const ENVIRONMENT_PATH = pathTemplate('environments/:id/+');

const TOTAL_COUNT_PATHS: readonly PathTemplate[] = [
	'backups',
	'backups/history',
	'events',
	'events/environment/:id',
	'environments/:id/activities',
	'environments/:id/images/builds',
	'environments/:id/images/patches',
	'environments/:id/volumes/:volume/backups',
	'environments/:id/projects/:project/backups'
].map(pathTemplate);

function withTotals(route: APIRoute): APIRoute {
	if (route.method !== 'GET') return route;
	const segments = trimSlashes(route.path).split('/');
	if (!TOTAL_COUNT_PATHS.some((template) => matchPath(template, segments))) return route;
	if (route.query.some((item) => item.name === 'includeTotal')) return route;
	return { ...route, query: [...route.query, { name: 'includeTotal', value: 'true' }] };
}

function applyRules(
	rules: readonly RouteRule[],
	method: string,
	segments: readonly string[]
): RouteTarget | undefined {
	for (const { method: expected, from, to, options } of rules) {
		if (expected !== ANY && expected !== method) continue;
		const params = matchPath(from, segments);
		if (!params) continue;
		const action = params.action && (ACTION_ALIASES[params.action] ?? params.action);
		return { action, ...options, path: fillPath(to, params) };
	}
	return undefined;
}

function withAction(query: QueryItem[], action: string | undefined): QueryItem[] {
	if (action === undefined) return query;
	return [{ name: 'action', value: action }, ...query.filter((item) => item.name !== 'action')];
}

function translateRoute(route: APIRoute): APIRoute {
	const method = route.method.toUpperCase();
	const segments = trimSlashes(route.path).split('/');
	if (matchPath(ENVIRONMENT_PATH, segments)) {
		const target = applyRules(ENVIRONMENT_RULES, method, segments.slice(2));
		if (target) {
			return {
				method: target.method ?? method,
				path: target.global ? target.path : `environments/${segments[1]}/${target.path}`,
				query: withAction(route.query, target.action)
			};
		}
	}
	const target = applyRules(GLOBAL_RULES, method, segments);
	if (!target) return { method, path: route.path, query: route.query };
	return {
		method: target.method ?? method,
		path: target.path,
		query: withAction(route.query, target.action)
	};
}

function withAgentPaths(route: APIRoute): APIRoute {
	const path = trimLeadingSlashes(route.path);
	const slashes = route.path.slice(0, route.path.length - path.length);
	if (path === 'environments' || path.startsWith('environments/')) {
		return { ...route, path: `${slashes}agents${path.slice('environments'.length)}` };
	}
	if (path.startsWith('events/environment/')) {
		return { ...route, path: `${slashes}events/agent/${path.slice('events/environment/'.length)}` };
	}
	return route;
}

export function translateRouteForV3(route: APIRoute): APIRoute {
	return withAgentPaths(withTotals(translateRoute(route)));
}
