import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { clearSettings, saveSettings } from '../use-firebase-settings';

const mocks = vi.hoisted(() => ({
	setOptions: vi.fn(),
	clearOptions: vi.fn(),
	firebaseDidChange: vi.fn()
}));

vi.mock('expo-application', () => ({}));
vi.mock('expo-clipboard', () => ({}));
vi.mock('@/ui/components/use-unsaved-changes', () => ({}));
vi.mock('@/ui/toast', () => ({}));
vi.mock('@/core/firebase-config', () => ({ validateFirebaseSettings: () => undefined }));
vi.mock('@/stores/push-notification-coordinator', () => ({
	usePushNotificationCoordinator: {
		getState: () => ({ firebaseDidChange: mocks.firebaseDidChange })
	}
}));
vi.mock('../../../../../modules/arcane-firebase', () => ({ ArcaneFirebase: mocks }));

const settings = { projectId: 'p', applicationId: 'a', apiKey: 'k', senderId: 's' };

describe('Firebase settings', () => {
	beforeEach(() => {
		mocks.setOptions.mockReset().mockResolvedValue('applied');
		mocks.clearOptions.mockReset().mockResolvedValue('applied');
		mocks.firebaseDidChange.mockReset().mockResolvedValue(undefined);
	});

	it('returns the native error when clearing fails', async () => {
		mocks.clearOptions.mockRejectedValue(new Error('Could not save'));
		await expect(clearSettings()).resolves.toBe('Could not save');
	});

	it('treats a stopped Firebase as a successful clear', async () => {
		mocks.clearOptions.mockResolvedValue('failed');
		await expect(clearSettings()).resolves.toBeUndefined();
	});

	it('returns errors raised after the native call', async () => {
		mocks.firebaseDidChange.mockRejectedValue(new Error('Registration failed'));
		await expect(saveSettings(settings)).resolves.toBe('Registration failed');
		await expect(clearSettings()).resolves.toBe('Registration failed');
	});
});
