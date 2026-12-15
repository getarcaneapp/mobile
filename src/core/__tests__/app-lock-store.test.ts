import { expect, it, vi } from 'vite-plus/test';

import { AppLock, useAppLock } from '../app-lock/app-lock-store';

const { authenticate, listen, resume } = vi.hoisted(() => ({
	resume: vi.fn(),
	authenticate: vi.fn<() => Promise<{ success: boolean }>>(),
	listen: vi.fn<(_: string, change: (state: string) => void) => { remove: () => void }>(() => ({
		remove: vi.fn()
	}))
}));

vi.mock('react-native', () => ({
	Platform: { OS: 'ios' },
	AppState: { currentState: 'active', addEventListener: listen }
}));
vi.mock('expo-local-authentication', () => ({
	authenticateAsync: authenticate,
	isEnrolledAsync: async () => false,
	supportedAuthenticationTypesAsync: async () => []
}));
vi.mock('@/core/storage', () => ({ Keys: {}, storage: { bool: () => true, number: () => 0 } }));
vi.mock('../../../modules/arcane-lock-window', () => ({ ArcaneLockWindow: { resume } }));

it('prompts once, offers retry after cancellation and locks before uncovering on resume', async () => {
	authenticate.mockResolvedValueOnce({ success: false }).mockResolvedValue({ success: true });
	const stop = AppLock.start();
	const change = listen.mock.calls[0]![1];
	expect(useAppLock.getState().canRetry).toBe(false);
	await vi.waitFor(() => expect(useAppLock.getState().canRetry).toBe(true));
	change('inactive');
	change('active');
	expect(authenticate).toHaveBeenCalledTimes(1);
	await useAppLock.getState().unlock();
	expect(useAppLock.getState().isLocked).toBe(false);
	change('background');
	change('active');
	expect(resume).toHaveBeenLastCalledWith(true);
	expect(useAppLock.getState().canRetry).toBe(false);
	await vi.waitFor(() => expect(useAppLock.getState().isLocked).toBe(false));
	expect(authenticate).toHaveBeenCalledTimes(3);

	authenticate.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce({ success: false });
	change('background');
	change('active');
	change('background');
	change('active');
	await vi.waitFor(() => expect(useAppLock.getState().canRetry).toBe(true));
	expect(useAppLock.getState().isLocked).toBe(true);
	expect(authenticate).toHaveBeenCalledTimes(5);
	stop();
});
