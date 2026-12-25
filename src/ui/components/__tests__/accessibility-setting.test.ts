import { expect, it, vi } from 'vite-plus/test';

import { accessibilitySetting } from '@/ui/components/accessibility-setting';

it('shares one native listener and only notifies when the setting changes', async () => {
	let change: (enabled: boolean) => void = () => {};
	const listen = vi.fn((next: typeof change) => {
		change = next;
	});
	const setting = accessibilitySetting({ read: async () => true, listen });
	const first = vi.fn();
	const second = vi.fn();
	expect(setting.current()).toBeUndefined();
	const unsubscribe = setting.subscribe(first);
	setting.subscribe(second);
	await vi.waitFor(() => expect(setting.current()).toBe(true));
	expect(listen).toHaveBeenCalledTimes(1);
	change(true);
	expect(first).toHaveBeenCalledTimes(1);
	unsubscribe();
	change(false);
	expect(setting.current()).toBe(false);
	expect(first).toHaveBeenCalledTimes(1);
	expect(second).toHaveBeenCalledTimes(2);
});
