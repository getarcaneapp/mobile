import { describe, expect, it, vi } from 'vite-plus/test';

import { closeScreen } from '../close-screen';

const makeRouter = (canGoBack: boolean) => ({
	back: vi.fn(),
	canGoBack: () => canGoBack,
	replace: vi.fn()
});

describe('closeScreen', () => {
	it('goes back when a screen is underneath', () => {
		const router = makeRouter(true);
		closeScreen(router);
		expect(router.back).toHaveBeenCalledOnce();
		expect(router.replace).not.toHaveBeenCalled();
	});

	it('returns to the start route when it is the only screen left', () => {
		const router = makeRouter(false);
		closeScreen(router);
		expect(router.back).not.toHaveBeenCalled();
		expect(router.replace).toHaveBeenCalledExactlyOnceWith('/');
	});
});
