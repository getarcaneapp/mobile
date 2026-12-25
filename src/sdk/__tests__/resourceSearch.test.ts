import { describe, expect, it } from 'vite-plus/test';

import { AuthManager } from '../auth/AuthManager';
import { InMemoryTokenStore } from '../auth/TokenStore';
import { APIGenerationState } from '../client/apiGeneration';
import { ArcaneTransport } from '../client/ArcaneTransport';
import { EnvironmentID, RetryPolicy } from '../client/environment';
import { RESTService } from '../http/RESTService';
import { ResourceSearchResponse } from '../models/search/ResourceSearch';
import { SearchService } from '../services/SearchService';
import { isoIn, mockFetch } from './helpers';

const BASE = 'https://arcane.test';

function makeService(handler: Parameters<typeof mockFetch>[0]) {
	const { fetch, requests } = mockFetch(handler);
	const tokenStore = new InMemoryTokenStore({
		accessToken: 'access',
		refreshToken: 'refresh',
		expiresAt: isoIn(3600)
	});
	const authManager = new AuthManager({ baseURL: BASE, tokenStore, fetch });
	const transport = new ArcaneTransport({
		baseURL: BASE,
		apiGeneration: new APIGenerationState('v3'),
		authManager,
		fetch,
		streamingFetch: fetch,
		retryPolicy: RetryPolicy.default
	});
	return {
		service: new SearchService(new RESTService(transport, EnvironmentID.localDocker)),
		requests
	};
}

describe('resource search decoding', () => {
	it('decodes results and failed environments', () => {
		const response = ResourceSearchResponse.decode({
			success: true,
			data: [
				{ type: 'container', id: 'c1', name: 'web', detail: 'running', environmentId: '0' },
				{ type: 'user', id: 'u1', name: 'admin' },
				{
					type: 'backup',
					id: 'b1',
					name: 'data',
					detail: 'succeeded',
					environmentId: 'e2',
					targetType: 'volume',
					targetId: 'data',
					createdAt: '2026-12-09T10:00:00Z'
				}
			],
			failedEnvironments: [{ environment: { id: 'e3', name: 'Edge' }, message: 'offline' }]
		});
		expect(response.results).toHaveLength(3);
		expect(response.results[0]).toEqual({
			type: 'container',
			id: 'c1',
			name: 'web',
			detail: 'running',
			environmentId: '0',
			targetType: undefined,
			targetId: undefined,
			createdAt: undefined
		});
		expect(response.results[1]?.environmentId).toBeUndefined();
		expect(response.results[2]).toMatchObject({ targetType: 'volume', targetId: 'data' });
		expect(response.failedEnvironments).toEqual([
			{ environment: { id: 'e3', name: 'Edge' }, message: 'offline' }
		]);
	});

	it('treats missing data and empty strings as absent', () => {
		expect(ResourceSearchResponse.decode({ success: true, data: null })).toEqual({
			results: [],
			failedEnvironments: []
		});
		const [result] = ResourceSearchResponse.decode({
			data: [{ type: 'image', id: 'sha256:abc', name: '', environmentId: '' }]
		}).results;
		expect(result?.name).toBe('');
		expect(result?.environmentId).toBeUndefined();
	});
});

describe('SearchService.resources', () => {
	it('sends the query, environments, types and limit', async () => {
		const { service, requests } = makeService(() => ({
			status: 200,
			body: { success: true, data: [{ type: 'project', id: 'p1', name: 'demo' }] }
		}));
		const response = await service.resources({
			query: 'de mo',
			environmentIDs: ['0', 'e2'],
			types: ['project', 'container'],
			limit: 8
		});
		expect(response.results[0]?.name).toBe('demo');
		const url = new URL(requests[0]?.url ?? '');
		expect(url.pathname).toBe('/api/search');
		expect(url.searchParams.get('query')).toBe('de mo');
		expect(url.searchParams.get('environments')).toBe('0,e2');
		expect(url.searchParams.get('types')).toBe('project,container');
		expect(url.searchParams.get('limit')).toBe('8');
	});
});
