import {
	ArcaneError,
	ArcaneTimeoutError,
	CancellationError,
	isAbortError
} from '../errors/ArcaneError';
import type { ArcaneHTTPResponseInfo } from '../types/proxySession';
import type { PreparedRequest } from '../client/proxyRequestSupport';

export interface FetchResponseLike {
	readonly status: number;
	readonly url: string;
	readonly headers: Headers;
	readonly body: ReadableStream<Uint8Array> | null;
	text(): Promise<string>;
	arrayBuffer(): Promise<ArrayBuffer>;
}

export interface FetchInitLike {
	method?: string;
	headers?: Record<string, string>;
	body?: string | ArrayBuffer | Uint8Array | Blob | FormData | null;
	signal?: AbortSignal;
	credentials?: 'include' | 'omit' | 'same-origin';
	redirect?: 'follow' | 'manual' | 'error';
}

export type FetchLike = (input: string, init?: FetchInitLike) => Promise<FetchResponseLike>;

export const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;

const nativeFailures = [
	{ phrases: ['sockettimeoutexception'], message: 'The request timed out.' },
	{
		phrases: [
			'sslhandshakeexception',
			'sslpeerunverifiedexception',
			'certpathvalidatorexception',
			'trust anchor'
		],
		message: "The server's certificate is not trusted."
	},
	{
		phrases: ['failed to connect to', 'connection refused', 'econnrefused'],
		message: 'Could not connect to the server.'
	},
	{
		phrases: ['connection reset', 'connection abort', 'unexpected end of stream'],
		message: 'The network connection was lost.'
	}
];

const fetchPrefix = 'fetch failed: ';

function withoutExceptionName(cause: string): string {
	const separator = cause.indexOf(': ');
	const name = cause.slice(0, Math.max(separator, 0));
	return name.endsWith('Exception') && !name.includes(' ') ? cause.slice(separator + 2) : cause;
}

function networkErrorMessage(message: string): string {
	const lower = message.toLowerCase();
	if (lower === 'timeout') return 'The request timed out.';
	const known = nativeFailures.find(({ phrases }) =>
		phrases.some((phrase) => lower.includes(phrase))
	);
	if (known) return known.message;
	const text = message.startsWith(fetchPrefix) ? message.slice(fetchPrefix.length) : message;
	return withoutExceptionName(text.split('Caused by: ').at(-1) ?? text).trim();
}

export function networkError(error: unknown): unknown {
	if (
		!(error instanceof Error) ||
		error instanceof TypeError ||
		error instanceof ArcaneError ||
		error instanceof ArcaneTimeoutError ||
		isAbortError(error)
	)
		return error;
	return new TypeError(networkErrorMessage(error.message), { cause: error });
}

export function withNetworkErrors(fetchImpl: FetchLike): FetchLike {
	return async (input, init) => {
		try {
			return await fetchImpl(input, init);
		} catch (error) {
			throw networkError(error);
		}
	};
}

export function linkSignals(signal: AbortSignal | undefined, timeoutMs: number | undefined) {
	const controller = new AbortController();
	let didTimeOut = false;
	const onAbort = () => controller.abort(signal?.reason);
	if (signal) {
		if (signal.aborted) controller.abort(signal.reason);
		else signal.addEventListener('abort', onAbort);
	}
	const timer =
		timeoutMs !== undefined && timeoutMs > 0 && Number.isFinite(timeoutMs)
			? setTimeout(() => {
					didTimeOut = true;
					controller.abort();
				}, timeoutMs)
			: undefined;
	return {
		signal: controller.signal,
		timedOut: () => didTimeOut,
		clearTimeout: () => {
			if (timer !== undefined) clearTimeout(timer);
		},
		dispose: () => {
			if (timer !== undefined) clearTimeout(timer);
			signal?.removeEventListener('abort', onAbort);
		}
	};
}

export function responseInfo(
	response: FetchResponseLike,
	requestURL: string
): ArcaneHTTPResponseInfo {
	return { url: response.url || requestURL, status: response.status, headers: response.headers };
}

export function throwIfAborted(signal: AbortSignal | undefined): void {
	if (signal?.aborted) throw new CancellationError();
}

export interface SendOptions {
	body?: FetchInitLike['body'];
	signal?: AbortSignal;
	timeoutMs?: number;
	timeoutUntilHeaders?: boolean;
}

export interface SentRequest {
	response: FetchResponseLike;
	info: ArcaneHTTPResponseInfo;
	release: () => void;
	bodyError: (error: unknown) => unknown;
}

export async function send(
	fetchImpl: FetchLike,
	request: PreparedRequest,
	options: SendOptions = {}
): Promise<SentRequest> {
	throwIfAborted(options.signal);
	const linked = linkSignals(options.signal, options.timeoutMs);
	const bodyError = (error: unknown): unknown => {
		if (linked.timedOut()) return new ArcaneTimeoutError();
		if (isAbortError(error) || options.signal?.aborted) return new CancellationError();
		return networkError(error);
	};
	try {
		const response = await fetchImpl(request.url, {
			method: request.method,
			headers: request.headers,
			body: options.body ?? undefined,
			signal: linked.signal,
			credentials: request.handleCookies ? 'include' : 'omit',
			redirect: 'manual'
		});
		if (options.timeoutUntilHeaders) linked.clearTimeout();
		return {
			response,
			info: responseInfo(response, request.url),
			release: linked.dispose,
			bodyError
		};
	} catch (error) {
		linked.dispose();
		if (linked.timedOut()) throw new ArcaneTimeoutError();
		if (isAbortError(error) || options.signal?.aborted) throw new CancellationError();
		throw error;
	}
}

export async function readText({ response, bodyError }: SentRequest): Promise<string> {
	try {
		return await response.text();
	} catch (error) {
		throw bodyError(error);
	}
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
	return new Promise((resolve, reject) => {
		if (signal?.aborted) {
			reject(new CancellationError());
			return;
		}
		const timer = setTimeout(() => {
			signal?.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		const onAbort = () => {
			clearTimeout(timer);
			reject(new CancellationError());
		};
		signal?.addEventListener('abort', onAbort, { once: true });
	});
}
