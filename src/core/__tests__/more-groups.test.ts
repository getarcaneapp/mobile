import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { AppTabIDs, iconColor, systemImage, tabBarTitle, tabTitle, type AppTab } from '../app-tab';
import {
	filterMoreGroups,
	moreGroups,
	moreTiles,
	serverSettingsGroups,
	workspaceGroups
} from '../../features/settings/more-groups';
import { materialSymbol } from '../../ui/symbols';

const search = (query: string, tabs: AppTab[]) =>
	filterMoreGroups(moreGroups, new Set(tabs), query).flatMap((group) => group.tabs);

describe('More destinations', () => {
	it('lists every destination once across pages and server settings', () => {
		const all = [
			...moreTiles,
			...workspaceGroups.flatMap((group) => group.tabs),
			...serverSettingsGroups.flatMap((group) => group.tabs)
		];
		assert.equal(new Set(all).size, all.length);
	});

	it('keeps sidebar groups in sync with both More screens', () => {
		assert.deepEqual(moreGroups, [...workspaceGroups, ...serverSettingsGroups]);
	});

	it('keeps server settings out of the page tiles', () => {
		const settings = new Set(serverSettingsGroups.flatMap((group) => group.tabs));
		assert.ok(
			![...moreTiles, ...workspaceGroups.flatMap((g) => g.tabs)].some((tab) => settings.has(tab))
		);
	});

	it('lists activities beside events and their retention in server settings', () => {
		const groupOf = (tab: AppTab) => moreGroups.find((group) => group.tabs.includes(tab))?.title;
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
