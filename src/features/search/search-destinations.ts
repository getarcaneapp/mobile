import { systemImage, tabTitle, type AppTab } from '@/core/app-tab';
import { AppSettingsRoutes } from '@/features/settings/app/app-settings-routes';
import { serverSettingsTitle, type MoreDestinationGroup } from '@/features/settings/more-groups';

import type { SearchItem, SearchSection } from './search-resources';

const settings = [
	{
		title: 'Profile',
		path: 'profile',
		symbol: 'person.crop.circle',
		keywords: 'account preferences'
	},
	{
		title: 'App Settings',
		path: 'app-settings',
		symbol: 'gearshape',
		keywords: 'app lock advanced features notifications cache'
	},
	{
		title: 'Appearance',
		path: AppSettingsRoutes.appearance,
		symbol: 'paintpalette.fill',
		keywords: 'theme dark mode accent color tab labels launch animation'
	},
	{
		title: 'Edit Tabs',
		path: AppSettingsRoutes.editTabs,
		symbol: 'rectangle.3.group.fill',
		keywords: 'tab bar'
	},
	{ title: 'Preview Features', path: 'preview-features', symbol: 'sparkles', keywords: '' },
	{ title: serverSettingsTitle, path: 'server-settings', symbol: 'server.rack', keywords: '' }
];

export function localSections(
	query: string,
	groups: MoreDestinationGroup[],
	visibleTabs: ReadonlySet<AppTab>,
	hasServerSettings: boolean
): SearchSection[] {
	const term = query.trim().toLocaleLowerCase();
	if (!term) return [];
	const pages = groups.flatMap((group) =>
		group.tabs.map((tab): SearchItem => ({
			id: `page:${tab}`,
			title: tabTitle[tab],
			subtitle: visibleTabs.has(tab) ? 'Tab' : group.title,
			symbol: systemImage[tab],
			tab,
			target: { kind: 'page', tab }
		}))
	);
	const matches = settings
		.filter(
			(item) =>
				(item.path !== 'server-settings' || hasServerSettings) &&
				`${item.title} ${item.keywords}`.toLocaleLowerCase().includes(term)
		)
		.map(({ title, path, symbol }): SearchItem => ({
			id: `setting:${path}`,
			title,
			symbol,
			tab: 'settings',
			target: { kind: 'route', route: { path, params: {} } }
		}));
	return [
		{ id: 'pages', title: 'Pages', items: pages },
		{ id: 'settings', title: 'Settings', items: matches }
	].filter((section) => section.items.length > 0);
}

export type SearchHistory = { scope: string; items: SearchItem[] };

const emptyHistory: SearchItem[] = [];

export function recentItems(history: SearchHistory, scope: string): SearchItem[] {
	return history.scope === scope ? history.items : emptyHistory;
}

export function rememberResult(
	history: SearchHistory,
	scope: string,
	item: SearchItem
): SearchHistory {
	const others = recentItems(history, scope).filter((previous) => previous.id !== item.id);
	return { scope, items: [item, ...others].slice(0, 8) };
}
