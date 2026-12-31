import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

const auth = vi.hoisted(() => ({
	hasCredential: true,
	me: vi.fn<() => Promise<unknown>>(),
	authenticate: vi.fn<() => Promise<unknown>>(),
	finishTOTP: vi.fn<(args: { transactionId: string; code: string }) => Promise<unknown>>()
}));
const stored = vi.hoisted<Record<string, string | number>>(() => ({
	serverURL: 'https://arcane.example.com'
}));
const demo = vi.hoisted(() => ({
	startHeartbeat: vi.fn<(onSessionLost: () => void) => void>(),
	endSession: vi.fn(async () => {})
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
	DemoService: demo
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
vi.mock('@/core/storage', () => ({
	Keys: {
		serverURL: 'serverURL',
		activeEnvironmentID: 'activeEnvironmentID',
		demoEndsAt: 'demoEndsAt'
	},
	defaults: { getBoolean: () => false, set: () => {} },
	storage: {
		string: (key: string) => stored[key],
		number: (key: string) => stored[key],
		bool: () => undefined,
		json: () => undefined,
		has: () => true,
		set: () => {},
		remove: (key: string) => {
			delete stored[key];
		},
		subscribe: () => () => {}
	}
}));
vi.mock('@/stores/connection-profile-store', () => ({
	useConnectionProfileStore: {
		getState: () => ({ headersFor: () => ({}) }),
		subscribe: () => () => {}
	}
}));
vi.mock('@/sdk/client/ArcaneClient', () => ({
	ArcaneClient: class {
		auth = { me: auth.me, logout: async () => {}, authenticate: auth.authenticate };
		passkeys = { finishTOTP: auth.finishTOTP };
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

describe('signing in with an authenticator code', () => {
	const challenge = {
		transactionId: 'tx',
		method: 'totp',
		methods: ['totp'],
		options: {},
		expiresAt: '2027-01-01T00:00:00Z'
	};

	it('keeps the challenge after a wrong code and while the app is in the background', async () => {
		auth.authenticate.mockResolvedValue({ kind: 'mfaRequired', value: challenge });
		auth.finishTOTP.mockRejectedValue(
			ArcaneError.server('BAD_REQUEST', 'invalid authenticator code')
		);
		const manager = useClientManager.getState();
		await manager.login('kyle', 'password');
		await manager.retryConnectionBootstrapIfNeeded();
		await manager.completePendingMFAWithTOTP('123456');

		expect(auth.finishTOTP).toHaveBeenCalledExactlyOnceWith({
			transactionId: 'tx',
			code: '123456'
		});
		expect(useClientManager.getState()).toMatchObject({
			pendingMFAChallenge: challenge,
			isLoading: false,
			errorMessage: expect.stringMatching(/invalid authenticator code/i) as string
		});
	});
});

describe('demo after an app restart', () => {
	const minute = 60_000;

	async function restart(minutesLeft: number, serverURL = 'https://demo.example.com') {
		vi.useFakeTimers();
		vi.resetModules();
		demo.startHeartbeat.mockClear();
		auth.me.mockReset();
		Object.assign(stored, { serverURL, demoEndsAt: Date.now() + minutesLeft * minute });
		const manager = (await import('@/stores/client-manager')).useClientManager;
		const errors = (await import('@/sdk/errors/ArcaneError')).ArcaneError;
		return { manager, errors };
	}

	const check = async (manager: typeof useClientManager) => {
		const running = manager.getState().checkExistingAuth();
		await vi.advanceTimersByTimeAsync(1000);
		await running;
	};

	const ended = {
		authState: 'setup',
		isDemoActive: false,
		demoEndsAt: undefined,
		demoExpiredMessage: expect.stringContaining('Your demo ended') as string
	};

	afterEach(() => void vi.useRealTimers());

	it('keeps the time left and ends on time', async () => {
		const { manager, errors } = await restart(5);
		expect(manager.getState()).toMatchObject({
			isDemoActive: true,
			demoEndsAt: stored.demoEndsAt
		});
		auth.me.mockRejectedValue(errors.transport('Network request failed'));
		await check(manager);
		expect(demo.startHeartbeat).toHaveBeenCalledOnce();
		expect(manager.getState().isDemoActive).toBe(true);
		await vi.advanceTimersByTimeAsync(5 * minute);
		expect(manager.getState()).toMatchObject(ended);
		expect(stored.demoEndsAt).toBeUndefined();
	});

	it('ends a demo that ran out while the app was closed', async () => {
		const { manager } = await restart(-1);
		await check(manager);
		expect(manager.getState()).toMatchObject(ended);
		expect(auth.me).not.toHaveBeenCalled();
	});

	it('ends a demo the server no longer has', async () => {
		const { manager, errors } = await restart(5);
		auth.me.mockRejectedValue(errors.notFound());
		await check(manager);
		expect(manager.getState()).toMatchObject(ended);
	});

	it('ends a demo the server dropped while the app was in the background', async () => {
		const { manager, errors } = await restart(5);
		auth.me.mockRejectedValue(errors.transport('Network request failed'));
		await check(manager);
		demo.startHeartbeat.mock.lastCall?.[0]();
		expect(manager.getState()).toMatchObject(ended);
	});

	it('ignores a saved end time on any other server', async () => {
		const { manager } = await restart(5, 'https://arcane.example.com');
		expect(manager.getState()).toMatchObject({ isDemoActive: false, demoEndsAt: undefined });
	});
});
