import { parseAppLink } from '@/core/app-link';
import { isAppTab, type AppTab } from '@/core/app-tab';

export type WidgetLink = { tab: AppTab; environmentID?: string; environmentName?: string };

export function parseWidgetLink(path: string): WidgetLink | undefined {
	const link = parseAppLink(path);
	if (link?.action !== 'open') return undefined;
	const params = link.query;
	const rawTab = params.get('tab') ?? 'dashboard';
	const tab = isAppTab(rawTab) ? rawTab : 'dashboard';
	const environmentID = params.get('env')?.trim();
	const environmentName = params.get('name')?.trim();
	return {
		tab,
		environmentID: environmentID ? environmentID : undefined,
		environmentName: environmentName ? environmentName : undefined
	};
}

export function tabHref(tab: AppTab, visibleTabs: readonly AppTab[]): string {
	if (tab === 'settings') return '/(tabs)/(more)/more';
	return visibleTabs.includes(tab) ? `/(tabs)/(${tab})/${tab}` : `/(tabs)/(more)/${tab}`;
}

let pendingLaunchTab: AppTab | undefined;

export const PendingLaunchRoute = {
	set(tab: AppTab) {
		pendingLaunchTab = tab;
	},
	peek: (): AppTab | undefined => pendingLaunchTab,
	clear() {
		pendingLaunchTab = undefined;
	}
};
