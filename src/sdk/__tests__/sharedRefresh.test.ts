import { describe, expect, it } from 'vite-plus/test';

import { AuthManager } from '../auth/AuthManager';
import { InMemoryTokenStore, type TokenPair } from '../auth/TokenStore';
import type { FetchLike } from '../http/fetching';
import { isoIn, jsonResponse } from './helpers';

const BASE = 'https://arcane.test';

class SlowTokenStore extends InMemoryTokenStore {
	override async saveTokens(tokens: TokenPair): Promise<void> {
		await new Promise((resolve) => setTimeout(resolve, 20));
		await super.saveTokens(tokens);
	}
}

function singleUseServer() {
	let current = 'refresh-0';
	let rotations = 0;
	const presented: string[] = [];
	const fetch: FetchLike = async (url, init) => {
		const { refreshToken } = JSON.parse(init?.body as string) as { refreshToken: string };
		presented.push(refreshToken);
		const accepted = refreshToken === current;
		if (accepted) current = `refresh-${(rotations += 1)}`;
		const next = current;
		await new Promise((resolve) => setTimeout(resolve, accepted ? 10 : 1));
		return accepted
			? jsonResponse(url, {
					status: 200,
					body: {
						success: true,
						data: { token: `access-${next}`, refreshToken: next, expiresAt: isoIn(3600) }
					}
				})
			: jsonResponse(url, { status: 401, body: { success: false, error: 'invalid token' } });
	};
	return { fetch, presented };
}

const signedIn = () =>
	new SlowTokenStore({ accessToken: 'access', refreshToken: 'refresh-0', expiresAt: isoIn(3600) });

describe('clients sharing one session', () => {
	it('spend a single-use refresh token once', async () => {
		const tokenStore = signedIn();
		const { fetch, presented } = singleUseServer();
		const previous = new AuthManager({ baseURL: BASE, tokenStore, fetch });
		const rebuilt = new AuthManager({ baseURL: BASE, tokenStore, fetch });

		const [first, second] = await Promise.all([previous.refreshTokens(), rebuilt.refreshTokens()]);

		expect(presented).toEqual(['refresh-0']);
		expect(second).toEqual(first);
		expect(await tokenStore.loadTokens()).toEqual(first);
	});

	it('reuse a rotated token that is still being saved', async () => {
		const tokenStore = signedIn();
		const { fetch, presented } = singleUseServer();
		const previous = new AuthManager({ baseURL: BASE, tokenStore, fetch });
		const rebuilt = new AuthManager({ baseURL: BASE, tokenStore, fetch });

		const first = previous.refreshTokens();
		await new Promise((resolve) => setTimeout(resolve, 18));
		const second = await rebuilt.refreshTokens();

		expect(presented).toEqual(['refresh-0']);
		expect(second).toEqual(await first);
	});

	it('refresh on their own when the other client could not reach the server', async () => {
		const tokenStore = signedIn();
		const { fetch, presented } = singleUseServer();
		const blocked = new AuthManager({
			baseURL: BASE,
			tokenStore,
			fetch: () => Promise.reject(new TypeError('offline'))
		});
		const rebuilt = new AuthManager({ baseURL: BASE, tokenStore, fetch });

		const [first, second] = await Promise.allSettled([
			blocked.refreshTokens(),
			rebuilt.refreshTokens()
		]);

		expect(first.status).toBe('rejected');
		expect(second).toMatchObject({ status: 'fulfilled', value: { refreshToken: 'refresh-1' } });
		expect(presented).toEqual(['refresh-0']);
	});

	it('keep sessions with different refresh tokens apart', async () => {
		const { fetch } = singleUseServer();
		const other = new InMemoryTokenStore({
			accessToken: 'other',
			refreshToken: 'someone-else',
			expiresAt: isoIn(3600)
		});
		const [mine, theirs] = await Promise.allSettled([
			new AuthManager({ baseURL: BASE, tokenStore: signedIn(), fetch }).refreshTokens(),
			new AuthManager({ baseURL: BASE, tokenStore: other, fetch }).refreshTokens()
		]);

		expect(mine.status).toBe('fulfilled');
		expect(theirs.status).toBe('rejected');
	});
});
