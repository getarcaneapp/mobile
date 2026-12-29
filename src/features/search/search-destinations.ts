import { systemImage, tabTitle, type AppTab } from '@/core/app-tab';
import { AppSettingsRoutes } from '@/features/settings/app/app-settings-routes';
import { serverSettingsTitle, type MoreDestinationGroup } from '@/features/settings/more-groups';

import type { SearchItem, SearchSection } from './search-resources';

const quickPages: AppTab[] = ['containers', 'projects', 'images', 'networks', 'volumes', 'events'];

const appSettings = {
	title: 'App Settings',
	path: 'app-settings',
	symbol: 'gearshape',
	keywords: 'app lock advanced features notifications cache'
};

const settings = [
	{
		title: 'Profile',
		path: 'profile',
		symbol: 'person.crop.circle',
		keywords: 'account preferences'
	},
	appSettings,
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
	{
		title: 'Agent Colors',
		path: AppSettingsRoutes.environmentColors,
		symbol: 'paintpalette.fill',
		keywords: 'appearance preview features'
	},
	{
		title: 'Edit Dashboard',
		path: AppSettingsRoutes.dashboardWidgets,
		symbol: 'square.grid.2x2',
		keywords: 'widgets preview features'
	},
	{ title: 'Preview Features', path: 'preview-features', symbol: 'sparkles', keywords: '' },
	{ title: serverSettingsTitle, path: 'server-settings', symbol: 'server.rack', keywords: '' }
];

function pageItem(tab: AppTab, subtitle?: string): SearchItem {
	return {
		id: `page:${tab}`,
		title: tabTitle[tab],
		subtitle,
		symbol: systemImage[tab],
		tab,
		target: { kind: 'page', tab }
	};
}

function settingItem({ title, path, symbol }: typeof appSettings): SearchItem {
	return {
		id: `setting:${path}`,
		title,
		symbol,
		tab: 'settings',
		target: { kind: 'route', route: { path, params: {} } }
	};
}

export function initialSections(
	recent: SearchItem[],
	available: ReadonlySet<AppTab>
): SearchSection[] {
	const shortcuts = quickPages.filter((tab) => available.has(tab)).map((tab) => pageItem(tab));
	shortcuts.push(settingItem(appSettings));
	const items = shortcuts.filter((item) => !recent.some((opened) => opened.id === item.id));
	return [
		{ id: 'recent', title: 'Recently Opened', items: recent },
		{ id: 'shortcuts', title: 'Quick Access', items }
	].filter((section) => section.items.length > 0);
}

export function localSections(
	query: string,
	groups: MoreDestinationGroup[],
	visibleTabs: ReadonlySet<AppTab>,
	shown: { serverSettings: boolean; editDashboard: boolean }
): SearchSection[] {
	const term = query.trim().toLocaleLowerCase();
	if (!term) return [];
	const pages = groups.flatMap((group) =>
		group.tabs.map((tab) => pageItem(tab, visibleTabs.has(tab) ? 'Tab' : group.title))
	);
	const matches = settings
		.filter(
			(item) =>
				(item.path !== 'server-settings' || shown.serverSettings) &&
				(item.path !== AppSettingsRoutes.dashboardWidgets || shown.editDashboard) &&
				`${item.title} ${item.keywords}`.toLocaleLowerCase().includes(term)
		)
		.map(settingItem);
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
