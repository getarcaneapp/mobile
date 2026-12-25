import { beforeEach, expect, it, vi } from 'vite-plus/test';

vi.hoisted(() => vi.stubGlobal('__DEV__', false));
const state = vi.hoisted(() => ({
	storage: new Map<string, unknown>(),
	secrets: new Map<string, string>(),
	locked: false,
	cloudDelete: vi.fn(async () => {}),
	cloudLoad: vi.fn<() => Promise<unknown>>()
}));

vi.mock('react-native', () => ({
	AppState: { addEventListener: () => ({ remove: () => {} }) },
	Platform: { OS: 'ios' }
}));
vi.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
vi.mock('expo-secure-store', () => ({
	WHEN_UNLOCKED: 1,
	AFTER_FIRST_UNLOCK: 2,
	getItem: (key: string) => {
		if (state.locked) throw new Error('User interaction is not allowed.');
		return state.secrets.get(key) ?? null;
	},
	setItem: (key: string, value: string) => state.secrets.set(key, value),
	deleteItemAsync: async (key: string) => state.secrets.delete(key)
}));
vi.mock('@/core/storage', () => ({
	storage: {
		json: (key: string) => state.storage.get(key),
		setJSON: (key: string, value: unknown) => state.storage.set(key, value),
		remove: (key: string) => state.storage.delete(key)
	}
}));
vi.mock('@/core/connection-profiles/connection-profile-cloud', async () => {
	const { ConnectionProfilePayload } =
		await import('@/core/connection-profiles/connection-profile-sync');
	return {
		profileCloud: {
			kind: async () => 'iCloudKeychain',
			load: async () => ConnectionProfilePayload.empty,
			save: async () => {}
		},
		credentialCloud: {
			isSupported: true,
			profileIDs: async () => new Set(['ID']),
			load: state.cloudLoad,
			save: async () => {},
			delete: state.cloudDelete
		},
		headersCloud: { isSupported: false },
		passwordManager: { isSupported: false }
	};
});

import { useConnectionProfileStore } from '@/stores/connection-profile-store';

const store = () => useConnectionProfileStore.getState();

beforeEach(() => {
	state.locked = false;
	state.cloudDelete.mockClear();
});

it('keeps saved sign-ins when the keychain cannot be read', async () => {
	state.cloudLoad.mockRejectedValue(new Error('User interaction is not allowed.'));
	const profile = store().save('Home', 'https://arcane.example.com');
	store().saveCredential(profile, 'admin', 'secret');
	expect(state.secrets.size).toBe(1);

	state.locked = true;
	store().loadLocal();
	await store().refreshFromCloud();
	expect(state.secrets.size).toBe(1);
	expect(store().hasSavedCredential(profile)).toBe(true);
	expect(state.cloudDelete).not.toHaveBeenCalled();

	state.locked = false;
	expect(store().savedCredential(profile)).toMatchObject({ username: 'admin', password: 'secret' });
});

it('still removes a sign-in whose stored value is damaged', () => {
	const profile = store().save('Home', 'https://arcane.example.com');
	store().saveCredential(profile, 'admin', 'secret');
	for (const key of state.secrets.keys()) state.secrets.set(key, 'not json');
	store().loadLocal();
	expect(store().hasSavedCredential(profile)).toBe(false);
});
