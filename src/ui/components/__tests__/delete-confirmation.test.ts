import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('expo-router', () => ({ useNavigation: () => ({}) }));

import {
	ROOT_CONFIRMATION_HOST,
	clearDeleteConfirmation,
	presentDeleteConfirmation,
	registerSheetConfirmationHost,
	releaseConfirmationHost,
	useDeleteConfirmationPresenter
} from '../delete-confirmation/presenter';

const config = { title: 'Check for Updates', actions: [] };
const request = () => useDeleteConfirmationPresenter.getState().request;

describe('confirmation hosts', () => {
	afterEach(() => clearDeleteConfirmation());

	it('uses the root host when no sheet is presented', () => {
		presentDeleteConfirmation(config);
		expect(request()?.hostID).toBe(ROOT_CONFIRMATION_HOST);
	});

	it('uses the topmost sheet and falls back as sheets close', () => {
		const closeLower = registerSheetConfirmationHost('lower');
		const closeUpper = registerSheetConfirmationHost('upper');
		presentDeleteConfirmation(config);
		expect(request()?.hostID).toBe('upper');
		closeUpper();
		presentDeleteConfirmation(config);
		expect(request()?.hostID).toBe('lower');
		closeLower();
		presentDeleteConfirmation(config);
		expect(request()?.hostID).toBe(ROOT_CONFIRMATION_HOST);
	});

	it('keeps an explicit host', () => {
		const close = registerSheetConfirmationHost('sheet');
		presentDeleteConfirmation(config, { hostID: 'system-prune' });
		expect(request()?.hostID).toBe('system-prune');
		close();
	});

	it('returns a way to dismiss its own request only', () => {
		const onDismiss = vi.fn();
		const dismiss = presentDeleteConfirmation(config, { onDismiss });
		presentDeleteConfirmation(config);
		expect(onDismiss).toHaveBeenCalledOnce();
		dismiss();
		expect(request()).toBeDefined();
		presentDeleteConfirmation(config, { onDismiss })();
		expect(request()).toBeUndefined();
		expect(onDismiss).toHaveBeenCalledTimes(2);
	});

	it('dismisses the request of a released host only', () => {
		const onDismiss = vi.fn();
		presentDeleteConfirmation(config, { hostID: 'sheet', onDismiss });
		releaseConfirmationHost('other');
		expect(request()?.hostID).toBe('sheet');
		expect(onDismiss).not.toHaveBeenCalled();
		releaseConfirmationHost('sheet');
		expect(request()).toBeUndefined();
		expect(onDismiss).toHaveBeenCalledOnce();
	});
});
