import { describe, expect, it, vi } from 'vite-plus/test';

import { friendlyErrorMessage, shouldRefreshNetworkSession } from '@/core/errors';
import { boundedData } from '@/core/networking/remote-data-limits';

import { InMemoryTokenStore } from '../auth/TokenStore';
import { ArcaneClient, type ArcaneClientConfiguration } from '../client/ArcaneClient';
import type { FetchInitLike, FetchLike, FetchResponseLike } from '../http/fetching';
import { OIDCAuthenticator } from '../oidc/OIDCAuthenticator';
import { ArcanePasskeyAuthenticator } from '../passkeys/ArcanePasskeyAuthenticator';
import { isoIn, jsonResponse, mockFetch } from './helpers';

vi.mock('expo/fetch', () => ({ fetch: vi.fn() }));

const BASE = 'https://arcane.test';

function makeClient(fetch: FetchLike, options: Partial<ArcaneClientConfiguration> = {}) {
	return new ArcaneClient({
		baseURL: BASE,
		tokenStore: new InMemoryTokenStore({
			accessToken: 'old',
			refreshToken: 'refresh',
			expiresAt: isoIn(3600)
		}),
		apiGeneration: 'v3',
		fetch,
		streamingFetch: fetch,
		retryPolicy: { maxAttempts: 1, baseBackoffMs: 0, maxBackoffMs: 0 },
		...options
	});
}

const rejected = (promise: Promise<unknown>): Promise<unknown> =>
	promise.then(
		() => {
			throw new Error('Expected a rejection');
		},
		(error: unknown) => error
	);

function stalledResponse(url: string, init?: FetchInitLike): FetchResponseLike {
	const stalled = () =>
		new Promise<never>((_, reject) => {
			init?.signal?.addEventListener('abort', () =>
				reject(new DOMException('The operation was aborted.', 'AbortError'))
			);
		});
	return {
		status: 200,
		url,
		headers: new Headers({ 'Content-Type': 'application/json' }),
		body: new ReadableStream({
			start: (controller) => {
				void stalled().catch((error: unknown) => controller.error(error));
			}
		}),
		text: stalled,
		arrayBuffer: stalled
	};
}

describe('native network failures', () => {
	const android = (cause: string) =>
		`fetch failed: Call to function 'NativeRequest.start' has been rejected.\n→ Caused by: ${cause}`;

	it.each([
		['fetch failed: Could not connect to the server.', "Can't reach the server"],
		['fetch failed: The request timed out.', 'Connection timed out'],
		['fetch failed: A server with the specified hostname could not be found.', 'Server not found'],
		[
			'fetch failed: The certificate for this server is invalid. You might be connecting to a server that is pretending to be “nas.local”.',
			'Secure connection failed'
		],
		[
			android('java.net.ConnectException: Failed to connect to /10.0.0.5:3552'),
			"Can't reach the server"
		],
		[android('java.net.SocketTimeoutException: timeout'), 'Connection timed out'],
		[
			android(
				'java.net.UnknownHostException: Unable to resolve host "nas.example": No address associated with hostname'
			),
			'Server not found'
		],
		[
			android(
				'javax.net.ssl.SSLHandshakeException: java.security.cert.CertPathValidatorException: Trust anchor for certification path not found.'
			),
			'Secure connection failed'
		]
	])('explains %s', async (message, expected) => {
		const error = await rejected(makeClient(() => Promise.reject(new Error(message))).auth.me());

		expect(error).toMatchObject({ kind: 'transport' });
		expect(friendlyErrorMessage(error)).toContain(expected);
	});

	it('marks an unreachable server as recoverable', async () => {
		const offline = () =>
			Promise.reject(new Error('fetch failed: Could not connect to the server.'));

		expect(shouldRefreshNetworkSession(await rejected(makeClient(offline).auth.me()))).toBe(true);
	});

	it('retries reads but not writes', async () => {
		let attempts = 0;
		const client = makeClient(
			() => {
				attempts += 1;
				return Promise.reject(new Error('fetch failed: The network connection was lost.'));
			},
			{ retryPolicy: { maxAttempts: 3, baseBackoffMs: 0, maxBackoffMs: 0 } }
		);

		await rejected(client.auth.me());
		expect(attempts).toBe(3);

		attempts = 0;
		await rejected(client.containers.restart({ id: 'abc' }));
		expect(attempts).toBe(1);
	});
});

describe('stalled responses', () => {
	const stalled: FetchLike = async (url, init) => stalledResponse(url, init);

	it('reports a timeout instead of a cancellation', async () => {
		const error = await rejected(makeClient(stalled, { timeoutMs: 20 }).auth.me());

		expect(error).toMatchObject({ kind: 'transport', message: 'The request timed out.' });
	});

	it('times out bounded downloads', async () => {
		const error = await rejected(boundedData(makeClient(stalled, { timeoutMs: 20 }), 'agents/0'));

		expect(error).toMatchObject({ kind: 'transport', message: 'The request timed out.' });
	});

	it('still reports a caller abort as a cancellation', async () => {
		const controller = new AbortController();
		const pending = rejected(makeClient(stalled).withSignal(controller.signal).auth.me());
		setTimeout(() => controller.abort(), 5);

		expect(await pending).toMatchObject({ name: 'CancellationError' });
	});
});

describe('redirects', () => {
	function redirecting(location: string) {
		const redirects: (string | undefined)[] = [];
		const fetch: FetchLike = async (url, init) => {
			redirects.push(init?.redirect);
			return jsonResponse(url, { status: 307, body: '', headers: { Location: location } });
		};
		return { fetch, redirects };
	}

	it('never lets the platform follow a redirect with credentials attached', async () => {
		const { fetch, redirects } = redirecting('https://login.example/');
		const client = makeClient(fetch);

		await rejected(client.auth.me());
		await rejected(client.auth.login({ username: 'arcane', password: 'secret' }));
		await rejected(client.auth.refresh());
		await rejected(client.activities.stream().collect());

		expect(redirects).toEqual(['manual', 'manual', 'manual', 'manual']);
	});

	it('reports a login portal as a proxy', async () => {
		const { fetch } = redirecting('https://login.example/?next=/api/auth/me');

		expect(await rejected(makeClient(fetch).auth.me())).toMatchObject({
			kind: 'proxyAuthenticationRequired'
		});
	});

	it('names the address when the server has moved', async () => {
		const { fetch } = redirecting('https://nas.local:8443/api/auth/me');
		const client = makeClient(fetch, { baseURL: 'http://nas.local' });

		expect(await rejected(client.auth.me())).toMatchObject({
			kind: 'transport',
			message: 'This server redirects to https://nas.local:8443. Check the server address.'
		});
	});
});

describe('generation probe', () => {
	it('keeps the remembered generation when a portal answers the probe', async () => {
		let portal = true;
		const { fetch, requests } = mockFetch(() =>
			portal
				? { status: 200, body: '<html></html>', headers: { 'Content-Type': 'text/html' } }
				: { status: 200, body: { success: true, currentVersion: 'v3.5.0', data: {} } }
		);
		const client = makeClient(fetch, { apiGeneration: undefined, fallbackAPIGeneration: 'v3' });

		await rejected(client.environments.get({ id: '0' }));
		expect(client.currentAPIGeneration()).toBeUndefined();

		portal = false;
		await client.environments.get({ id: '0' });
		expect(client.currentAPIGeneration()).toBe('v3');
		expect(requests.at(-1)?.url).toBe(`${BASE}/api/agents/0`);
	});
});

describe('uploads', () => {
	it('reuse a token another request already refreshed', async () => {
		let refreshes = 0;
		const { fetch } = mockFetch(({ url, headers }) => {
			if (url.endsWith('/auth/refresh')) {
				refreshes += 1;
				return {
					status: 200,
					body: {
						success: true,
						data: { token: 'new', refreshToken: 'next', expiresAt: isoIn(3600) }
					}
				};
			}
			return headers.Authorization === 'Bearer new'
				? { status: 200, body: { success: true, data: {} } }
				: {
						status: 401,
						body: { success: false, error: 'Unauthorized' },
						delayMs: url.endsWith('/upload') ? 40 : 0
					};
		});
		const client = makeClient(fetch);

		await Promise.all([
			client.rest.get('agents/0'),
			client.transport.multipartUpload('upload', {
				files: [{ fieldName: 'file', filename: 'a.txt', text: 'x' }]
			})
		]);

		expect(refreshes).toBe(1);
	});
});

describe('browser sign-in', () => {
	it('shows why the identity provider refused', () => {
		expect(() =>
			OIDCAuthenticator.parseCallback(
				'arcane-mobile://oidc-callback?error=access_denied&error_description=User%20is%20not%20assigned&state=s'
			)
		).toThrow('The identity provider rejected the sign-in. User is not assigned');
	});

	it('sends custom proxy headers for the passkey manifest', async () => {
		const { fetch, requests } = mockFetch(() => ({ status: 404, body: '' }));
		const authenticator = new ArcanePasskeyAuthenticator(
			makeClient(fetch, { additionalHeaders: { 'CF-Access-Client-Id': 'id' } }),
			{
				presentAuthSession: async () => undefined,
				randomBytes: (count) => new Uint8Array(count),
				sha256: async (data) => data
			}
		);

		await authenticator.isBridgeAvailable();

		expect(requests[0]).toMatchObject({
			url: `${BASE}/arcane-mobile-passkey.json`,
			headers: { 'CF-Access-Client-Id': 'id' }
		});
	});
});
