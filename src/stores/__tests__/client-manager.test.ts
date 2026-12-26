import { expect, it, vi } from 'vite-plus/test';

const auth = vi.hoisted(() => ({
	hasCredential: true,
	me: vi.fn<() => Promise<unknown>>()
}));

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-crypto', () => ({
	CryptoDigestAlgorithm: {},
	digestStringAsync: async () => '',
	randomUUID: () => 'id'
}));
vi.mock('@/core/auth/auth-session', () => ({
	ArcaneMobileOIDC: {},
	passkeyAuthenticatorOptions: {},
	presentAuthSession: async () => {}
}));
vi.mock('@/core/auth/avatar-disk-cache', () => ({ AvatarDiskCache: { clear: () => {} } }));
vi.mock('@/core/auth/demo-service', () => ({
	demoBaseURL: 'https://demo.example.com',
	DemoError: class extends Error {},
	DemoService: {}
}));
vi.mock('@/core/auth/token-store', () => ({
	CredentialBinding: { origin: 'https://arcane.example.com', bind: () => {}, unbind: () => {} },
	CredentialLease: class {
		retire() {}
	},
	CredentialPersistenceCoordinator: class {},
	OriginTokenStore: class {},
	SecureStoreTokenStore: class {}
}));
vi.mock('@/core/storage', () => {
	const values: Record<string, string> = { serverURL: 'https://arcane.example.com' };
	return {
		Keys: { serverURL: 'serverURL', activeEnvironmentID: 'activeEnvironmentID' },
		defaults: { getBoolean: () => false, set: () => {} },
		storage: {
			string: (key: string) => values[key],
			bool: () => undefined,
			json: () => undefined,
			has: () => true,
			set: () => {},
			subscribe: () => () => {}
		}
	};
});
vi.mock('@/stores/connection-profile-store', () => ({
	useConnectionProfileStore: {
		getState: () => ({ headersFor: () => ({}) }),
		subscribe: () => () => {}
	}
}));
vi.mock('@/sdk/client/ArcaneClient', () => ({
	ArcaneClient: class {
		auth = { me: auth.me };
		authManager = {
			hasRefreshCredential: async () => auth.hasCredential,
			retirePendingAuthenticationOperations: () => {}
		};
		settings = {
			getPublicSettings: async () => {
				throw new Error('offline');
			}
		};
		withSignal() {
			return this;
		}
	}
}));

import { ArcaneError } from '@/sdk/errors/ArcaneError';
import { useClientManager } from '@/stores/client-manager';

it('keeps retrying the connection after a retry that ended in a sign-out', async () => {
	vi.useFakeTimers();
	const manager = useClientManager.getState();
	const offline = ArcaneError.transport('Network request failed');
	const check = async () => {
		const running = manager.checkExistingAuth();
		await vi.advanceTimersByTimeAsync(1000);
		await running;
	};

	auth.me.mockRejectedValue(offline);
	await check();
	expect(useClientManager.getState().authState).toBe('login');

	auth.me.mockRejectedValue(ArcaneError.unauthorized());
	await manager.retryConnectionBootstrapIfNeeded();

	auth.me.mockRejectedValue(offline);
	await check();
	auth.me.mockClear();
	const retry = manager.retryConnectionBootstrapIfNeeded();
	await vi.advanceTimersByTimeAsync(1000);
	await retry;
	expect(auth.me).toHaveBeenCalled();
	vi.useRealTimers();
});

it('retries the connection after the server was restarting', async () => {
	vi.useFakeTimers();
	const manager = useClientManager.getState();

	auth.me.mockRejectedValue(ArcaneError.server('HTTP_502', 'Bad Gateway'));
	const running = manager.checkExistingAuth();
	await vi.advanceTimersByTimeAsync(1000);
	await running;
	expect(useClientManager.getState().authState).toBe('login');

	auth.me.mockClear();
	const retry = manager.retryConnectionBootstrapIfNeeded();
	await vi.advanceTimersByTimeAsync(1000);
	await retry;
	expect(auth.me).toHaveBeenCalled();
	vi.useRealTimers();
});
