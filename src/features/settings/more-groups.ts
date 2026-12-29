import { tabTitle, type AppTab } from '@/core/app-tab';

export type MoreDestinationGroup = { title: string; tabs: AppTab[] };

export const resourcesGroup: MoreDestinationGroup = {
	title: 'Resources',
	tabs: [
		'dashboard',
		'projects',
		'containers',
		'images',
		'networks',
		'networkTopology',
		'ports',
		'volumes',
		'swarm',
		'podman',
		'imageVulnerabilities'
	]
};

const viewParents: Partial<Record<AppTab, AppTab>> = { networkTopology: 'networks' };

export const workspaceGroups: MoreDestinationGroup[] = [
	{
		title: 'Activity',
		tabs: ['updates', 'events', 'activities']
	},
	{
		title: 'Automation',
		tabs: ['gitOps', 'jobs', 'builds']
	}
];

export const serverSettingsTitle = 'Server Settings';

export const serverSettingsGroups: MoreDestinationGroup[] = [
	{
		title: 'Users & Access',
		tabs: [
			'users',
			'roles',
			'groups',
			'apiKeys',
			'authentication',
			'oidcRoleMappings',
			'federatedCredentials'
		]
	},
	{
		title: 'Configuration',
		tabs: [
			'notifications',
			'webhooks',
			'variables',
			'containerRegistries',
			'gitRepositories',
			'templateRegistries'
		]
	},
	{
		title: 'Maintenance',
		tabs: ['systemBackups', 'activityHistory', 'diagnostics']
	}
];

export const destinationGroups: MoreDestinationGroup[] = [
	resourcesGroup,
	...workspaceGroups,
	...serverSettingsGroups
];

const searchKeywords: Partial<Record<AppTab, string>> = {
	activities: 'activity history, activity center, background tasks',
	activityHistory: 'activity history, history retention, max entries, cleanup',
	builds: 'builds, buildkit, depot',
	gitRepositories: 'automation',
	networkTopology: 'network topology',
	webhooks: 'automation'
};

export const moreTileColumns = 3;

export function tileRows(tabs: readonly AppTab[]): (AppTab | undefined)[][] {
	const rows: (AppTab | undefined)[][] = [];
	for (let index = 0; index < tabs.length; index += moreTileColumns) {
		const row: (AppTab | undefined)[] = tabs.slice(index, index + moreTileColumns);
		while (row.length < moreTileColumns) row.push(undefined);
		rows.push(row);
	}
	return rows;
}

export function filterMoreGroups(
	groups: readonly MoreDestinationGroup[],
	available: ReadonlySet<AppTab>,
	search: string
): MoreDestinationGroup[] {
	const query = search.trim().toLocaleLowerCase();
	return groups.flatMap((group) => {
		const accessible = group.tabs.filter((tab) => available.has(tab));
		const matches = query
			? accessible.filter((tab) =>
					[tabTitle[tab], group.title, searchKeywords[tab] ?? ''].some((text) =>
						text.toLocaleLowerCase().includes(query)
					)
				)
			: accessible;
		return matches.length ? [{ title: group.title, tabs: matches }] : [];
	});
}

export function moreTileGroups(
	available: ReadonlySet<AppTab>,
	visibleTabs: ReadonlySet<AppTab>
): MoreDestinationGroup[] {
	const listed = [...available].filter((tab) => {
		const parent = viewParents[tab];
		return !visibleTabs.has(tab) && (parent === undefined || !available.has(parent));
	});
	return filterMoreGroups([resourcesGroup, ...workspaceGroups], new Set(listed), '');
}

export function hasServerSettings(available: ReadonlySet<AppTab>): boolean {
	return filterMoreGroups(serverSettingsGroups, available, '').length > 0;
}
