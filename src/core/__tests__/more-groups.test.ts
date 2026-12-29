import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { AppTabIDs, iconColor, systemImage, tabBarTitle, tabTitle, type AppTab } from '../app-tab';
import {
	destinationGroups,
	filterMoreGroups,
	hasServerSettings,
	moreTileGroups,
	resourcesGroup,
	serverSettingsGroups,
	workspaceGroups
} from '../../features/settings/more-groups';
import { materialSymbol } from '../../ui/symbols';

const search = (query: string, tabs: AppTab[]) =>
	filterMoreGroups(destinationGroups, new Set(tabs), query).flatMap((group) => group.tabs);

const tiles = (available: AppTab[], visibleTabs: AppTab[] = []) =>
	moreTileGroups(new Set(available), new Set(visibleTabs)).flatMap((group) => group.tabs);

const serverSettingsTabs = serverSettingsGroups.flatMap((group) => group.tabs);

describe('More destinations', () => {
	it('lists every destination once across pages and server settings', () => {
		const all = destinationGroups.flatMap((group) => group.tabs);
		assert.equal(new Set(all).size, all.length);
		assert.deepEqual(destinationGroups, [
			resourcesGroup,
			...workspaceGroups,
			...serverSettingsGroups
		]);
	});

	it('keeps server settings out of the page tiles', () => {
		assert.ok(!tiles([...AppTabIDs]).some((tab) => serverSettingsTabs.includes(tab)));
	});

	it('lists settings-only automation pages under server settings', () => {
		const configuration = serverSettingsGroups.find((group) => group.title === 'Configuration');
		for (const tab of ['gitRepositories', 'webhooks'] as const) {
			assert.ok(configuration?.tabs.includes(tab));
			assert.deepEqual(tiles([tab]), []);
			assert.equal(hasServerSettings(new Set([tab])), true);
		}
		assert.deepEqual(tiles(['gitOps', 'jobs', 'builds']), ['gitOps', 'jobs', 'builds']);
	});

	it('offers server settings only when one of its pages is accessible', () => {
		assert.equal(hasServerSettings(new Set()), false);
		assert.equal(hasServerSettings(new Set(['containers', 'gitOps', 'jobs', 'events'])), false);
		for (const tab of serverSettingsTabs) assert.equal(hasServerSettings(new Set([tab])), true);
	});

	it('opens topology from networks and keeps a tile only without the network list', () => {
		assert.deepEqual(tiles(['networks', 'networkTopology', 'ports']), ['networks', 'ports']);
		assert.deepEqual(tiles(['networks', 'networkTopology'], ['networks']), []);
		assert.deepEqual(tiles(['networkTopology']), ['networkTopology']);
		assert.deepEqual(tiles(['networks']), ['networks']);
	});

	it('finds moved pages by their old group', () => {
		assert.deepEqual(search('automation', [...AppTabIDs]), [
			'gitOps',
			'jobs',
			'builds',
			'webhooks',
			'gitRepositories'
		]);
		assert.ok(search('resources', [...AppTabIDs]).includes('networkTopology'));
		for (const query of ['topology', 'network topology'])
			assert.deepEqual(search(query, [...AppTabIDs]), ['networkTopology']);
	});

	it('lists activities beside events and their retention in server settings', () => {
		const groupOf = (tab: AppTab) =>
			destinationGroups.find((group) => group.tabs.includes(tab))?.title;
		assert.equal(groupOf('activities'), 'Activity');
		assert.equal(groupOf('events'), 'Activity');
		assert.equal(groupOf('activityHistory'), 'Maintenance');
		assert.ok(serverSettingsGroups.some((group) => group.tabs.includes('activityHistory')));
	});

	it('tells activities, retention and events apart', () => {
		const tabs: AppTab[] = ['activities', 'activityHistory', 'events'];
		assert.deepEqual(
			tabs.map((tab) => tabTitle[tab]),
			['Activities', 'Activity Retention', 'Events']
		);
		assert.equal(tabBarTitle('activities'), 'Activities');
		for (const look of [
			tabs.map((tab) => systemImage[tab]),
			tabs.map((tab) => materialSymbol(systemImage[tab])),
			tabs.map(iconColor)
		])
			assert.equal(new Set(look).size, tabs.length);
	});

	it('finds activities and their retention by history', () => {
		const admin: AppTab[] = ['updates', 'events', 'activities', 'activityHistory', 'users'];
		assert.deepEqual(search('history', admin), ['activities', 'activityHistory']);
		assert.deepEqual(search(' Activity History ', admin), ['activities', 'activityHistory']);
		assert.deepEqual(search('activity center', admin), ['activities']);
		assert.deepEqual(search('retention', admin), ['activityHistory']);
		assert.deepEqual(search('history', ['events', 'activities']), ['activities']);
	});

	it('finds the image build page by what it does', () => {
		assert.equal(tabTitle.builds, 'Build Image');
		for (const query of ['builds', 'build image', 'depot'])
			assert.deepEqual(search(query, [...AppTabIDs]), ['builds']);
	});

	it('no longer finds the removed settings pages', () => {
		for (const query of [
			'timeouts',
			'agent tunnel',
			'branding',
			'oidc role mappings',
			'federated credentials'
		])
			assert.deepEqual(search(query, [...AppTabIDs]), []);
	});
});
