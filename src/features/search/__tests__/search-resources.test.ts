import { describe, expect, it } from 'vite-plus/test';

import type { AppTab } from '@/core/app-tab';
import { canAccessTab } from '@/core/auth/access';
import { ServerCapabilities } from '@/sdk/client/ServerCapabilities';
import type { ResourceSearchResult } from '@/sdk/models/search/ResourceSearch';
import type { User } from '@/sdk/models/user/User';

import { groupResults, searchableResourceTypes } from '../search-resources';

const available = (tabs: AppTab[]) => new Set<AppTab>(tabs);

describe('search destination', () => {
	it('is only offered on Arcane v3', () => {
		const context = {
			currentUser: { id: 'u', username: 'u', roles: ['user'] } as unknown as User,
			serverCapabilities: ServerCapabilities.make(),
			permissionsManifest: undefined,
			activeEnvironmentID: '0',
			allEnvironmentsPreview: false,
			advancedFeatures: false
		};
		expect(canAccessTab('search', { ...context, apiGeneration: 'v3' })).toBe(true);
		expect(canAccessTab('search', { ...context, apiGeneration: 'legacy' })).toBe(false);
	});
});

describe('searchable resource types', () => {
	it('only asks for types whose destination is reachable', () => {
		const types = searchableResourceTypes(available(['containers', 'volumes']));
		expect(types).toContain('container');
		expect(types).toContain('volume');
		expect(types).toContain('backup');
		expect(types).not.toContain('project');
		expect(types).not.toContain('user');
	});
});

describe('grouping results', () => {
	const names = (id: string) => ({ '0': 'Local', e2: 'Edge' })[id];

	it('groups by type in a fixed order with environment labels and detail routes', () => {
		const results: ResourceSearchResult[] = [
			{ type: 'project', id: 'p1', name: 'demo', detail: 'running', environmentId: 'e2' },
			{ type: 'container', id: 'c 1', name: 'web', detail: 'running', environmentId: '0' },
			{ type: 'container', id: 'c 1', name: 'web', detail: 'running', environmentId: '0' },
			{ type: 'image', id: 'sha256:0123456789abcdef', name: '', environmentId: 'e9' }
		];
		const sections = groupResults(results, available(['containers', 'projects', 'images']), names);
		expect(sections.map((s) => s.id)).toEqual(['container', 'project', 'image']);
		const [container] = sections[0]!.items;
		expect(sections[0]!.items).toHaveLength(1);
		expect(container).toMatchObject({
			title: 'web',
			subtitle: 'Local · running',
			tab: 'containers'
		});
		expect(container!.target).toEqual({
			kind: 'route',
			route: { path: 'container/c%201', params: { envID: '0' } }
		});
		expect(sections[1]!.items[0]!.target).toEqual({
			kind: 'route',
			route: { path: 'project/p1', params: { envID: 'e2', name: 'demo' } }
		});
		expect(sections[2]!.items[0]).toMatchObject({ title: '0123456789ab', subtitle: 'e9' });
	});

	it('routes backups to their resource or drops them when unreachable', () => {
		const backups: ResourceSearchResult[] = [
			{
				type: 'backup',
				id: 'b1',
				name: 'data',
				environmentId: '0',
				targetType: 'volume',
				targetId: 'data'
			},
			{
				type: 'backup',
				id: 'b2',
				name: 'demo',
				environmentId: '0',
				targetType: 'project',
				targetId: 'p1'
			},
			{ type: 'backup', id: 'b3', name: 'system', targetType: 'system' }
		];
		const [section] = groupResults(backups, available(['volumes']), names);
		expect(section!.items.map((item) => item.target)).toEqual([
			{ kind: 'route', route: { path: 'volume/data/backups', params: { envID: '0' } } }
		]);
		const all = groupResults(backups, available(['volumes', 'projects', 'systemBackups']), names);
		expect(all[0]!.items).toHaveLength(3);
		expect(all[0]!.items[2]!.target).toEqual({
			kind: 'route',
			route: { path: 'systemBackups', params: {} }
		});
	});

	it('skips unknown types', () => {
		expect(
			groupResults([{ type: 'future-thing', id: 'x', name: 'x' }], available(['containers']), names)
		).toEqual([]);
	});
});
