import { describe, expect, it } from 'vite-plus/test';

import { AuthManager } from '../auth/AuthManager';
import { InMemoryTokenStore } from '../auth/TokenStore';
import { ArcaneTransport } from '../client/ArcaneTransport';
import { EnvironmentID, RetryPolicy } from '../client/environment';
import { RESTService } from '../http/RESTService';
import { GitOpsService } from '../services/GitOpsService';
import { isoIn, mockFetch, type MockReply, type RecordedRequest } from './helpers';

const BASE = 'https://arcane.test';
const drift = {
	status: 'in_sync',
	configuration: [],
	runtime: [],
	checkedAt: '2026-01-01T00:00:00Z'
};

function makeClient(status: Record<string, unknown>, version: MockReply['status'] = 200) {
	const { fetch, requests } = mockFetch((request: RecordedRequest): MockReply => {
		if (request.url.endsWith('/api/app/version'))
			return version === 200
				? { status: 200, body: { currentVersion: '3.0.0', enabledFeatures: [] } }
				: { status: 404, body: { title: 'Not Found', status: 404 } };
		if (request.url.includes('/status'))
			return { status: 200, body: { success: true, data: status } };
		return {
			status: 200,
			body: {
				success: true,
				data: { success: true, skipped: true, message: 'No managed files changed' }
			}
		};
	});
	const authManager = new AuthManager({
		baseURL: BASE,
		tokenStore: new InMemoryTokenStore({
			accessToken: 'access',
			refreshToken: 'refresh',
			expiresAt: isoIn(3600)
		}),
		fetch
	});
	const transport = new ArcaneTransport({
		baseURL: BASE,
		authManager,
		fetch,
		streamingFetch: fetch,
		retryPolicy: RetryPolicy.default
	});
	return {
		gitops: new GitOpsService(new RESTService(transport, EnvironmentID.localDocker)),
		requests
	};
}

const calls = (requests: RecordedRequest[]) =>
	requests.slice(1).map((request) => `${request.method} ${request.url.replace(BASE, '')}`);

describe('GitOps drift', () => {
	it('checks drift on demand', async () => {
		const { gitops, requests } = makeClient({ id: 's1', mode: 'deploy', drift });
		const status = await gitops.getSyncStatus({ envID: 'e1', id: 's1', checkDrift: true });
		expect(status.drift?.status).toBe('in_sync');
		expect(calls(requests)).toEqual(['GET /api/agents/e1/gitops/syncs/s1/status?checkDrift=true']);
	});

	it('syncs changed files only after the server reports drift support', async () => {
		const { gitops, requests } = makeClient({ id: 's1', mode: 'deploy', drift });
		const result = await gitops.performSync({ envID: 'e1', id: 's1', changedFilesOnly: true });
		expect(result.skipped).toBe(true);
		expect(calls(requests)).toEqual([
			'GET /api/agents/e1/gitops/syncs/s1/status',
			'POST /api/agents/e1/gitops/syncs/s1?action=sync&changedFilesOnly=true'
		]);
	});

	it('never falls back to a full sync', async () => {
		for (const status of [
			{ id: 's1', mode: 'deploy' },
			{ id: 's1', mode: 'bidirectional', drift },
			{ id: 's1', mode: 'backup', drift }
		]) {
			const { gitops, requests } = makeClient(status);
			await expect(
				gitops.performSync({ envID: 'e1', id: 's1', changedFilesOnly: true })
			).rejects.toThrow();
			expect(requests.some((request) => request.method === 'POST')).toBe(false);
		}
	});

	it('rejects drift checks on older servers', async () => {
		const { gitops, requests } = makeClient({}, 404);
		await expect(gitops.getSyncStatus({ id: 's1', checkDrift: true })).rejects.toThrow();
		expect(requests).toHaveLength(1);
	});
});
