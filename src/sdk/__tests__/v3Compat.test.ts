import { describe, expect, it } from 'vite-plus/test';

import { AuthManager } from '../auth/AuthManager';
import { ArcaneTransport, decodePaginatedResponse } from '../client/ArcaneTransport';
import { EnvironmentID, RetryPolicy } from '../client/environment';
import { RESTService } from '../http/RESTService';
import { ContainersService } from '../services/ContainersService';
import { DashboardService } from '../services/DashboardService';
import { GitOpsService } from '../services/GitOpsService';
import { SettingsService } from '../services/SettingsService';
import { ItemEnvironment } from '../pagination/PaginatedResponse';
import { normalizeV3Environment, v3ResponseNormalizer } from '../client/v3Responses';
import { translateRouteForV3 } from '../client/v3Routes';
import { APIGenerationState } from '../client/apiGeneration';
import { InMemoryTokenStore } from '../auth/TokenStore';
import { SessionBootstrap } from '../models/auth/SessionBootstrap';
import { EnvironmentChangesEvent } from '../models/event/EnvironmentChanges';
import { AccessSurface } from '../models/role/PermissionsManifest';
import { isoIn, mockFetch, type MockReply, type RecordedRequest } from './helpers';

const BASE = 'https://arcane.test';

function route(method: string, path: string, query: { name: string; value?: string }[] = []) {
	const translated = translateRouteForV3({ method, path, query });
	const search = translated.query.map((item) => `${item.name}=${item.value ?? ''}`).join('&');
	return `${translated.method} ${translated.path}${search ? `?${search}` : ''}`;
}

describe('translateRouteForV3', () => {
	it('puts upgrade job targets in the agent path', () => {
		expect(route('POST', 'environments/0,e1,e2/system/upgrade/all')).toBe(
			'POST agents/0,e1,e2/system/upgrade/jobs'
		);
	});

	it('maps Podman routes onto agent paths', () => {
		expect(route('GET', 'environments/e1/podman/status')).toBe('GET agents/e1/podman/status');
		expect(
			route('POST', 'environments/e1/podman/pods/web', [{ name: 'action', value: 'restart' }])
		).toBe('POST agents/e1/podman/pods/web?action=restart');
		expect(route('PUT', 'environments/0/podman/quadlets/web.container')).toBe(
			'PUT agents/0/podman/quadlets/web.container'
		);
		expect(route('POST', 'environments/0/podman/kube/play')).toBe('POST agents/0/podman/kube/play');
	});

	it('turns legacy verb endpoints into action queries', () => {
		expect(route('POST', 'environments/0/containers/abc/restart')).toBe(
			'POST agents/0/containers/abc?action=restart'
		);
		expect(route('POST', 'environments/e1/projects/p1/up')).toBe(
			'POST agents/e1/projects/p1/deploy?action=up'
		);
		expect(
			route('POST', 'environments/e1/projects/p1/restart', [{ name: 'services', value: 'web' }])
		).toBe('POST agents/e1/projects/p1?action=restart&services=web');
		expect(route('POST', 'environments/0/system/containers/start-stopped')).toBe(
			'POST agents/0/system/containers?action=startstopped'
		);
		expect(route('POST', 'environments/0/volumes/data/backups/b1/restore-files')).toBe(
			'POST agents/0/volumes/data/backups/b1?action=restorefiles'
		);
		expect(route('POST', 'environments/0/image-updates/check-all')).toBe(
			'POST agents/0/images/updates/check?action=all'
		);
	});

	it('renames hyphenated resources and switches updates to PATCH', () => {
		expect(route('GET', 'api-keys')).toBe('GET apikeys');
		expect(route('PUT', 'api-keys/k1')).toBe('PATCH apikeys/k1');
		expect(route('GET', 'container-registries/pull-usage')).toBe('GET registries/usage');
		expect(route('PUT', 'environments/e1')).toBe('PATCH agents/e1');
		expect(route('PUT', 'environments/0/settings')).toBe('PATCH agents/0/settings');
		expect(route('GET', 'environments/0/job-schedules')).toBe('GET agents/0/jobs/schedules');
		expect(route('POST', 'environments/0/swarm/services/s1/scale')).toBe(
			'PATCH agents/0/swarm/services/s1'
		);
		expect(route('GET', 'app-version')).toBe('GET app/version');
	});

	it('moves git repositories under gitops', () => {
		expect(route('GET', 'customize/git-repositories')).toBe('GET gitops/repositories');
		expect(route('PUT', 'customize/git-repositories/r1')).toBe('PATCH gitops/repositories/r1');
		expect(route('DELETE', 'customize/git-repositories/r1')).toBe('DELETE gitops/repositories/r1');
		expect(route('POST', 'customize/git-repositories/r1/test')).toBe(
			'POST gitops/repositories/r1?action=test'
		);
		expect(route('GET', 'customize/git-repositories/r1/branches')).toBe(
			'GET gitops/repositories/r1/branches'
		);
	});

	it('moves notification settings out of the environment scope', () => {
		expect(route('GET', 'environments/e1/notifications/settings')).toBe(
			'GET notifications/settings'
		);
		expect(route('POST', 'environments/e1/notifications/test/discord')).toBe(
			'POST notifications/settings/discord?action=test'
		);
	});

	it('leaves unchanged routes alone', () => {
		expect(route('GET', 'environments/0/containers')).toBe('GET agents/0/containers');
		expect(route('PUT', 'environments/0/swarm/services/s1')).toBe('PUT agents/0/swarm/services/s1');
		expect(route('PUT', 'users/u1/role-assignments')).toBe('PUT users/u1/roles');
		expect(route('PUT', 'backups/recovery-key')).toBe('PUT backups/recovery/key');
	});

	it('routes system backup actions through the local agent', () => {
		expect(route('POST', 'backups/b1/restore')).toBe('POST agents/0/backups/b1?action=restore');
		expect(route('POST', 'backups/b1/restore-files')).toBe(
			'POST agents/0/backups/b1?action=restorefiles'
		);
		expect(route('POST', 'backups/b1/files/browse', [{ name: 'path', value: '/' }])).toBe(
			'POST agents/0/backups/b1/files/browse?path=/'
		);
		expect(route('POST', 'backups/b1/upload')).toBe('POST agents/0/backups/b1/upload');
		expect(route('DELETE', 'backups/b1')).toBe('DELETE agents/0/backups/b1');
		expect(route('POST', 'backups/discover')).toBe('POST backups/discover');
		expect(route('GET', 'backups/history')).toBe('GET backups/history?includeTotal=true');
	});

	it('renames environment routes to agents', () => {
		expect(route('GET', 'environments')).toBe('GET agents');
		expect(route('GET', '/environments/e1/')).toBe('GET /agents/e1/');
		expect(route('GET', 'environments/0/ws/containers/abc/logs')).toBe(
			'GET agents/0/ws/containers/abc/logs'
		);
		expect(route('POST', 'environments/0/swarm/join-environments')).toBe(
			'POST agents/0/swarm/join/agents'
		);
		expect(route('GET', 'events/environment/e1')).toBe('GET events/agent/e1?includeTotal=true');
		expect(route('GET', 'environments/0/volumes/data/backups')).toBe(
			'GET agents/0/volumes/data/backups?includeTotal=true'
		);
	});
});

describe('v3 response normalizers', () => {
	it('flattens settings snapshots into the legacy list', () => {
		const normalize = v3ResponseNormalizer('GET', 'environments/0/settings');
		const settings = [{ key: 'oidcEnabled', value: 'true', type: 'bool', locked: true }];
		expect(normalize?.({ settings, runtime: {}, readOnly: false })).toEqual(settings);
		expect(
			v3ResponseNormalizer('GET', 'settings/authentication')?.({ settings, readOnly: false })
		).toEqual(settings);
		expect(v3ResponseNormalizer('GET', 'settings')?.({ settings })).toEqual(settings);
		const envelope = v3ResponseNormalizer('PUT', 'environments/0/settings');
		expect(envelope?.({ settings, runtime: {}, readOnly: false })).toEqual({
			success: true,
			data: settings
		});
	});

	it('maps agent fields onto the edge model', () => {
		expect(
			normalizeV3Environment({
				id: 'e1',
				apiUrl: '',
				status: 'online',
				agentTransport: 'grpc',
				agentSecurityMode: 'mtls'
			})
		).toMatchObject({ isEdge: true, edgeTransport: 'grpc', edgeSecurityMode: 'mtls' });
		expect(normalizeV3Environment({ id: '0', apiUrl: '', status: 'online' })).toMatchObject({
			isEdge: false
		});
	});

	it('accepts the renamed environment scope mode', () => {
		const surface = AccessSurface.decode({
			id: 'route.dashboard',
			scopeMode: 'env-plus-global'
		});
		expect(surface.scopeMode).toBe('selected-env-plus-global');
	});
});

function makeClient(handler: (request: RecordedRequest) => MockReply) {
	const { fetch, requests } = mockFetch(handler);
	const tokenStore = new InMemoryTokenStore({
		accessToken: 'access',
		refreshToken: 'refresh',
		expiresAt: isoIn(3600)
	});
	const authManager = new AuthManager({ baseURL: BASE, tokenStore, fetch });
	const transport = new ArcaneTransport({
		baseURL: BASE,
		authManager,
		fetch,
		streamingFetch: fetch,
		retryPolicy: RetryPolicy.default
	});
	const rest = new RESTService(transport, EnvironmentID.localDocker);
	return {
		transport,
		containers: new ContainersService(rest),
		dashboard: new DashboardService(rest),
		gitops: new GitOpsService(rest),
		settings: new SettingsService(rest),
		requests
	};
}

describe('Git backup routes', () => {
	it('preserves the project, modes, agent and conflict resolution strategy on v3', async () => {
		const { gitops, requests } = makeClient(({ url }) => {
			if (url.endsWith('/api/app/version'))
				return { status: 200, body: { currentVersion: '3.0.0', enabledFeatures: [] } };
			if (url.includes('/syncs?'))
				return {
					status: 200,
					body: { success: true, data: [], pagination: { totalItems: 0, itemsPerPage: 1 } }
				};
			return { status: 200, body: { success: true, data: { success: true } } };
		});
		const args = { envID: 'e1', id: 's1' };
		await gitops.listSyncsPaginated({
			envID: 'e1',
			projectId: 'p1',
			mode: 'backup,bidirectional',
			limit: 1
		});
		await gitops.backupHistory({ ...args, limit: 20 });
		await gitops.previewBackup(args);
		await gitops.resolveBackupConflict({ ...args, body: { strategy: 'use_repository' } });
		const list = new URL(requests[1]?.url ?? '');
		expect(list.pathname).toBe('/api/agents/e1/gitops/syncs');
		expect(list.searchParams.get('mode')).toBe('backup,bidirectional');
		expect(list.searchParams.get('projectId')).toBe('p1');
		const path = `${BASE}/api/agents/e1/gitops/syncs/s1/backup`;
		expect(requests.slice(2).map((r) => `${r.method} ${r.url}`)).toEqual([
			`GET ${path}/history?limit=20`,
			`GET ${path}/preview`,
			`POST ${path}/resolve`
		]);
		expect(requests[4]?.body).toEqual({ strategy: 'use_repository' });
	});
});

describe('API generation detection', () => {
	it('detects v3 and rewrites requests', async () => {
		const { requests, ...client } = makeClient((request) => {
			if (request.url.endsWith('/api/app/version'))
				return { status: 200, body: { currentVersion: '3.0.0', enabledFeatures: [] } };
			if (request.url.includes('/api/agents/0/settings'))
				return {
					status: 200,
					body: {
						settings: [{ key: 'a', value: '1', type: 'string' }],
						runtime: {},
						readOnly: false
					}
				};
			return { status: 200, body: { success: true, data: { message: 'ok' } } };
		});

		await client.containers.restart({ envID: '0', id: 'abc' });
		const settings = await client.settings.getSettings({ envID: '0' });

		expect(client.transport.currentAPIGeneration()).toBe('v3');
		expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
			`GET ${BASE}/api/app/version`,
			`POST ${BASE}/api/agents/0/containers/abc?action=restart`,
			`GET ${BASE}/api/agents/0/settings`
		]);
		expect(settings).toEqual([{ key: 'a', value: '1', type: 'string' }]);
	});

	it('keeps legacy routes when the v3 probe is not found', async () => {
		const { requests, ...client } = makeClient((request) => {
			if (request.url.endsWith('/api/app/version'))
				return { status: 404, body: { title: 'Not Found', status: 404 } };
			return { status: 200, body: { success: true, data: { message: 'ok' } } };
		});

		await client.containers.restart({ envID: '0', id: 'abc' });

		expect(client.transport.currentAPIGeneration()).toBe('legacy');
		expect(requests[1]?.url).toBe(`${BASE}/api/environments/0/containers/abc/restart`);
	});
});

describe('API generation fallback', () => {
	it('uses the fallback generation when the probe is inconclusive', async () => {
		const state = new APIGenerationState(undefined, 'v3');
		expect(await state.resolve(async () => undefined)).toBe('v3');
		expect(await state.resolve(() => Promise.reject(new Error('offline')))).toBe('v3');
		expect(state.current).toBeUndefined();
		expect(await state.resolve(async () => 'legacy')).toBe('legacy');
	});
});

describe('v3 list totals', () => {
	it('requests exact totals from endpoints that skip counting by default', () => {
		expect(route('GET', 'environments/0/activities', [{ name: 'start', value: '0' }])).toBe(
			'GET agents/0/activities?start=0&includeTotal=true'
		);
		expect(route('GET', 'environments/a,b/activities')).toBe(
			'GET agents/a,b/activities?includeTotal=true'
		);
		expect(route('GET', 'events')).toBe('GET events?includeTotal=true');
		expect(route('GET', 'environments/0/containers')).toBe('GET agents/0/containers');
	});
});

describe('v3 change and bootstrap models', () => {
	it('decodes change revisions from the events stream channel', () => {
		const event = EnvironmentChangesEvent.decode({
			channel: 'events',
			eventLog: {
				type: 'changed',
				changes: [{ environmentId: 'e1', epoch: 'x', kinds: { container: 4, image: 2 } }]
			}
		});
		expect(event.changes).toEqual([
			{ environmentID: 'e1', epoch: 'x', kinds: { container: 4, image: 2 } }
		]);
		expect(EnvironmentChangesEvent.decode({ type: 'heartbeat' }).changes).toEqual([]);
	});

	it('decodes the session bootstrap with agent environments', () => {
		const bootstrap = SessionBootstrap.decode({
			user: {
				id: 'u1',
				username: 'admin',
				permissionsByEnv: { global: ['*'] },
				roleAssignments: [],
				isGlobalAdmin: true,
				canDelete: false,
				requiresPasswordChange: false
			},
			version: { currentVersion: '3.0.0', updateAvailable: false },
			environments: {
				success: true,
				data: [{ id: 'e1', apiUrl: '', status: 'online', agentTransport: 'grpc' }],
				pagination: { totalPages: 1, totalItems: 1, currentPage: 1, itemsPerPage: 20 }
			}
		});
		expect(bootstrap.user.id).toBe('u1');
		expect(bootstrap.permissionsManifest).toBeUndefined();
		expect(bootstrap.environments.data[0]).toMatchObject({ isEdge: true, edgeTransport: 'grpc' });
		expect(bootstrap.version.currentVersion).toBe('3.0.0');
	});
});

describe('multi-environment responses', () => {
	it('remembers the environment of each decoded row', () => {
		const response = decodePaginatedResponse(
			{
				success: true,
				data: [
					{ id: 'x', environmentId: 'a', environmentName: 'Alpha' },
					{ id: 'y', environmentId: 'b' }
				],
				pagination: { totalItems: 2, totalPages: 1, currentPage: 1, itemsPerPage: 50 },
				failedEnvironments: [
					{ environment: { id: 'c', name: 'c' }, message: 'Agent is not connected' }
				]
			},
			(raw) => ({ id: (raw as { id: string }).id })
		);
		expect(response.data).toEqual([{ id: 'x' }, { id: 'y' }]);
		expect(ItemEnvironment.get(response.data[0])).toEqual({ id: 'a', name: 'Alpha' });
		expect(ItemEnvironment.get(response.data[1])).toEqual({ id: 'b', name: undefined });
		expect(ItemEnvironment.get(ItemEnvironment.carry(response.data[0], { id: 'z' }))?.id).toBe('a');
		expect(response.failedEnvironments?.[0]?.environment.id).toBe('c');
	});

	it('builds dashboard snapshots for many environments from aggregated counts', async () => {
		const { requests, ...client } = makeClient((request) => {
			if (request.url.endsWith('/api/app/version'))
				return { status: 200, body: { currentVersion: '3.0.0', enabledFeatures: [] } };
			if (request.url.includes('/containers/counts'))
				return {
					status: 200,
					body: {
						success: true,
						data: { runningContainers: 3, stoppedContainers: 1, totalContainers: 4 },
						environments: [
							{
								environment: { id: 'a', name: 'Alpha' },
								data: { runningContainers: 3, stoppedContainers: 1, totalContainers: 4 }
							}
						],
						failedEnvironments: [
							{ environment: { id: 'b', name: 'b' }, message: 'Agent is not connected' }
						]
					}
				};
			return { status: 200, body: { success: true, data: {} } };
		});

		const { snapshots, failures } = await client.dashboard.snapshots({ envIDs: ['a', 'b'] });

		expect(snapshots.get('a')?.containers.counts.stoppedContainers).toBe(1);
		expect(snapshots.get('a')?.actionItems.items.map((item) => item.kind)).toEqual([
			'stopped_containers'
		]);
		expect(failures.get('b')).toBe('Agent is not connected');
		expect(requests.slice(1).map((request) => request.url.replace(BASE, ''))).toEqual(
			expect.arrayContaining([
				'/api/agents/a,b/containers/counts',
				'/api/agents/a,b/images/counts',
				'/api/agents/a,b/version'
			])
		);
		expect(requests).toHaveLength(6);
	});
});

describe('v3 retries', () => {
	it('does not retry a POST that v3 rewrites to PUT', async () => {
		const { requests, ...client } = makeClient((request) => {
			if (request.url.endsWith('/api/app/version'))
				return { status: 200, body: { currentVersion: '3.0.0', enabledFeatures: [] } };
			return { status: 504, body: {} };
		});

		await expect(
			client.containers.edit({ envID: '0', id: 'abc', body: {} as never })
		).rejects.toThrow();
		const edits = requests.filter((request) => request.url.endsWith('/containers/abc/config'));
		expect(edits.map((request) => request.method)).toEqual(['PUT']);
	});
});

describe('offline environments', () => {
	it('does not retry a remote environment the server reports as unavailable', async () => {
		const { requests, ...client } = makeClient((request) => {
			if (request.url.endsWith('/api/app/version')) return { status: 404, body: {} };
			return { status: 503, body: { error: 'Agent is not connected' } };
		});

		await expect(client.containers.statusCounts({ envID: 'remote' })).rejects.toThrow();
		expect(requests.filter((request) => request.url.includes('/remote/'))).toHaveLength(1);
		expect(client.transport.shouldRetry('GET', 503, 'environments/0/containers')).toBe(true);
		expect(client.transport.shouldRetry('GET', 503, 'environments/e1/containers')).toBe(false);
		expect(client.transport.shouldRetry('GET', 503, 'agents/e1/containers')).toBe(false);
		expect(client.transport.shouldRetry('GET', 503, 'agents/0/containers')).toBe(true);
		expect(client.transport.shouldRetry('GET', 502, 'environments/e1/containers')).toBe(true);
	});
});
