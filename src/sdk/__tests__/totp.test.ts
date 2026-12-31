import { describe, expect, it, vi } from 'vite-plus/test';

import { InMemoryTokenStore } from '../auth/TokenStore';
import { ArcaneClient } from '../client/ArcaneClient';
import { isoIn, mockFetch, type MockReply, type RecordedRequest } from './helpers';

vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));

const BASE = 'https://arcane.test';

const ok = (data: unknown): MockReply => ({ status: 200, body: { success: true, data } });

function signedInClient(handler: (request: RecordedRequest) => MockReply) {
	const tokenStore = new InMemoryTokenStore({
		accessToken: 'access',
		refreshToken: 'refresh',
		expiresAt: isoIn(3600)
	});
	const { fetch, requests } = mockFetch((request) =>
		request.url.endsWith('/auth/refresh')
			? ok({ token: 'access-2', refreshToken: 'refresh-2', expiresAt: isoIn(3600) })
			: handler(request)
	);
	const client = new ArcaneClient({
		baseURL: BASE,
		tokenStore,
		fetch,
		apiGeneration: 'v3',
		retryPolicy: { maxAttempts: 1, baseBackoffMs: 0, maxBackoffMs: 0 }
	});
	const sent = (path: string) => requests.filter((request) => request.url.endsWith(path));
	return { client, tokenStore, sent };
}

describe('authenticator app codes', () => {
	it('finish a sign-in and save the session', async () => {
		const { client, tokenStore, sent } = signedInClient(() =>
			ok({
				status: 'authenticated',
				token: 'mfa-access',
				refreshToken: 'mfa-refresh',
				expiresAt: isoIn(3600),
				user: { id: 'u1', username: 'kyle' }
			})
		);
		const result = await client.passkeys.finishTOTP({ transactionId: 'tx', code: '123456' });
		expect(result.kind).toBe('authenticated');
		expect(sent('/api/auth/mfa/totp')).toMatchObject([
			{ method: 'POST', body: { transactionId: 'tx', code: '123456' } }
		]);
		expect(await tokenStore.loadTokens()).toMatchObject({ accessToken: 'mfa-access' });
	});

	it('send the step-up token when starting setup and removing the app', async () => {
		const { client, sent } = signedInClient(() => ok({}));
		await client.passkeys.beginTOTPEnrollment({ stepUpToken: 'grant' });
		await client.passkeys.removeTOTP({ stepUpToken: 'grant' });
		await client.passkeys.finishTOTPEnrollment({ ceremonyId: 'c1', code: '123456' });
		const headers = expect.objectContaining({ 'X-Step-Up-Token': 'grant' }) as unknown;
		expect(sent('/api/auth/me/mfa/totp/begin')).toMatchObject([{ method: 'POST', headers }]);
		expect(sent('/api/auth/me/mfa/totp')).toMatchObject([{ method: 'DELETE', headers }]);
		expect(sent('/api/auth/me/mfa/totp/finish')).toMatchObject([
			{ method: 'POST', body: { ceremonyId: 'c1', code: '123456' } }
		]);
	});
});

describe('identity checks', () => {
	it('keep the session after a wrong password', async () => {
		const { client, tokenStore, sent } = signedInClient(() => ({
			status: 401,
			body: { success: false, error: 'password is incorrect' }
		}));
		await expect(client.passkeys.passwordStepUp({ password: 'nope' })).rejects.toThrow();
		expect(sent('/api/auth/me/passkeys/reauth/password').length).toBeGreaterThan(0);
		expect(await tokenStore.loadTokens()).toBeDefined();
	});
});
