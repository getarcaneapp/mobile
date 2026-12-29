import { beforeEach, expect, it, vi } from 'vite-plus/test';

const { manager, environments } = vi.hoisted(() => ({
	manager: {
		authState: 'authenticated',
		activeEnvironmentID: '0',
		setActiveEnvironment: vi.fn(),
		canAccess: () => true
	},
	environments: { hasLoaded: true, displayName: (id: string) => (id === '2' ? 'Edge' : undefined) }
}));
vi.mock('expo-router', () => ({ router: {} }));
vi.mock('@/core/shortcuts/shortcut-actions', () => ({ enqueueShortcutAction: () => {} }));
vi.mock('@/stores/client-manager', () => ({
	useClientManager: { getState: () => manager, subscribe: () => () => {} }
}));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => environments }
}));
vi.mock('@/stores/nav-tabs-store', () => ({
	resolveTabs: () => ['images'],
	useNavTabsStore: { getState: () => ({ pinnedTabs: [] }) }
}));

import { redirectSystemPath } from '@/core/system-links';

const open = (env: string) =>
	redirectSystemPath({ path: `arcane-mobile://open?tab=images&env=${env}`, initial: false });

beforeEach(() => {
	manager.setActiveEnvironment.mockClear();
	environments.hasLoaded = true;
});

it('only switches to an agent that exists once agents are loaded', () => {
	expect(open('gone')).toBe('/(tabs)/(images)/images');
	expect(manager.setActiveEnvironment).not.toHaveBeenCalled();
	open('2');
	expect(manager.setActiveEnvironment).toHaveBeenCalledWith('2', 'Edge');
	environments.hasLoaded = false;
	open('gone');
	expect(manager.setActiveEnvironment).toHaveBeenLastCalledWith('gone', 'gone');
});

it('opens the dashboard for links to removed pages and still opens builds', () => {
	const openTab = (tab: string, initial: boolean) =>
		redirectSystemPath({ path: `arcane-mobile://open?tab=${tab}`, initial });
	for (const removed of [
		'timeouts',
		'tunnel',
		'branding',
		'oidcRoleMappings',
		'federatedCredentials'
	]) {
		expect(openTab(removed, false)).toBe('/(tabs)/(more)/dashboard');
		expect(openTab(removed, true)).toBe('/(tabs)/(more)/dashboard');
	}
	expect(openTab('builds', false)).toBe('/(tabs)/(more)/builds');
});

it('still opens pages that moved in the menus', () => {
	for (const tab of ['networkTopology', 'gitRepositories', 'webhooks'])
		expect(redirectSystemPath({ path: `arcane-mobile://open?tab=${tab}`, initial: false })).toBe(
			`/(tabs)/(more)/${tab}`
		);
});
