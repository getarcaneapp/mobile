import { beforeEach, expect, it, vi } from 'vite-plus/test';

const saved = vi.hoisted(() => ({ tabs: undefined as unknown }));
vi.mock('@/core/storage', () => ({
	Keys: { navBarTabs: 'arcane.navBarTabs' },
	storage: { json: () => saved.tabs }
}));

import { mainDefaults } from '@/core/app-tab';

const pinnedTabs = async () => {
	vi.resetModules();
	const { useNavTabsStore } = await import('../nav-tabs-store');
	return useNavTabsStore.getState().pinnedTabs;
};

beforeEach(() => {
	saved.tabs = undefined;
});

it('restores the saved tab bar', async () => {
	saved.tabs = ['updates', 'containers', 'images', 'projects'];
	expect(await pinnedTabs()).toEqual(saved.tabs);
});

it.each(['timeouts', 'tunnel', 'branding', 'oidcRoleMappings', 'federatedCredentials'])(
	'falls back to the default tab bar when it holds the removed %s tab',
	async (removed) => {
		saved.tabs = [removed, 'containers', 'images', 'projects'];
		expect(await pinnedTabs()).toEqual(mainDefaults);
	}
);
