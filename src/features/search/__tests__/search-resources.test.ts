import { describe, expect, it } from 'vite-plus/test';

import type { AppTab } from '@/core/app-tab';
import { canAccessTab } from '@/core/auth/access';
import { ServerCapabilities } from '@/sdk/client/ServerCapabilities';
import type { ResourceSearchResult } from '@/sdk/models/search/ResourceSearch';
import type { User } from '@/sdk/models/user/User';

import {
	initialSections,
	localSections,
	recentItems,
	rememberResult,
	type SearchHistory
} from '../search-destinations';
import { groupResults, searchableResourceTypes } from '../search-resources';

const available = (tabs: AppTab[]) => new Set<AppTab>(tabs);

const nothing = { serverSettings: false, editDashboard: false };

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

describe('local search', () => {
	it('offers accessible shortcuts without repeating recently opened pages', () => {
		const tabs = available(['containers', 'networks']);
		const start = initialSections([], tabs);
		expect(start.map((section) => section.id)).toEqual(['shortcuts']);
		const shortcuts = start.flatMap((section) => section.items);
		expect(shortcuts.map((item) => item.target)).toEqual([
			{ kind: 'page', tab: 'containers' },
			{ kind: 'page', tab: 'networks' },
			{ kind: 'route', route: { path: 'app-settings', params: {} } }
		]);
		const recent = shortcuts.slice(0, 1);
		expect(initialSections(recent, tabs).map((section) => section.items)).toEqual([
			recent,
			shortcuts.slice(1)
		]);
		expect(initialSections(shortcuts, tabs).map((section) => section.id)).toEqual(['recent']);
	});

	it('matches settings by keyword and hides inaccessible server settings', () => {
		expect(localSections(' THEME ', [], available([]), nothing)[0]?.items[0]?.target).toEqual({
			kind: 'route',
			route: { path: 'settings/app/appearance', params: {} }
		});
		expect(localSections('server settings', [], available([]), nothing)).toEqual([]);
		const shown = { ...nothing, serverSettings: true };
		expect(localSections('server settings', [], available([]), shown)[0]?.items[0]?.title).toBe(
			'Server Settings'
		);
	});

	it('finds the pages that left Preview Features by their old location', () => {
		const paths = (query: string, editDashboard: boolean) =>
			localSections(query, [], available([]), { ...nothing, editDashboard })
				.flatMap((section) => section.items)
				.map((item) => (item.target.kind === 'route' ? item.target.route.path : item.target.tab));
		const colors = 'settings/app/environment-colors';
		const dashboard = 'settings/app/dashboard-widgets';
		expect(paths('preview features', true)).toEqual([colors, dashboard, 'preview-features']);
		expect(paths('preview features', false)).toEqual([colors, 'preview-features']);
		expect(paths('agent colors', false)).toEqual([colors]);
		expect(paths('edit dashboard', true)).toEqual([dashboard]);
		expect(paths('edit dashboard', false)).toEqual([]);
	});

	it('keeps the last eight distinct opens in the current scope only', () => {
		const [item] = localSections('profile', [], available([]), nothing).flatMap(
			(section) => section.items
		);
		if (!item) throw new Error('Expected a profile result');
		let history: SearchHistory = { scope: '', items: [] };
		for (let i = 0; i < 10; i++) history = rememberResult(history, 'a', { ...item, id: String(i) });
		history = rememberResult(history, 'a', { ...item, id: '5' });
		expect(recentItems(history, 'a').map((result) => result.id)).toEqual([
			'5',
			'9',
			'8',
			'7',
			'6',
			'4',
			'3',
			'2'
		]);
		expect(recentItems(history, 'b')).toEqual([]);
		expect(rememberResult(history, 'b', item).items).toEqual([item]);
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
		const container = sections[0]?.items[0];
		expect(sections[0]?.items).toHaveLength(1);
		expect(container).toMatchObject({
			title: 'web',
			subtitle: 'Local · running',
			tab: 'containers'
		});
		expect(container?.target).toEqual({
			kind: 'route',
			route: { path: 'container/c%201', params: { envID: '0' } }
		});
		expect(sections[1]?.items[0]?.target).toEqual({
			kind: 'route',
			route: { path: 'project/p1', params: { envID: 'e2', name: 'demo' } }
		});
		expect(sections[2]?.items[0]).toMatchObject({ title: '0123456789ab', subtitle: 'e9' });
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
		expect(section?.items.map((item) => item.target)).toEqual([
			{ kind: 'route', route: { path: 'volume/data/backups', params: { envID: '0' } } }
		]);
		const all = groupResults(backups, available(['volumes', 'projects', 'systemBackups']), names);
		expect(all[0]?.items).toHaveLength(3);
		expect(all[0]?.items[2]?.target).toEqual({
			kind: 'route',
			route: { path: 'systemBackups', params: {} }
		});
	});

	it('drops results for destinations not granted to the user', () => {
		expect(
			groupResults([{ type: 'user', id: '1', name: 'Admin' }], available(['containers']), names)
		).toEqual([]);
	});

	it('skips unknown types', () => {
		expect(
			groupResults([{ type: 'future-thing', id: 'x', name: 'x' }], available(['containers']), names)
		).toEqual([]);
	});
});
