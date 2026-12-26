import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { RequestBody } from '@/sdk/client/ArcaneTransport';
import {
	ArcaneError,
	ArcaneUnknownError,
	arcaneErrorFrom,
	type ArcaneErrorKind
} from '@/sdk/errors/ArcaneError';
import { linkSignals } from '@/sdk/http/fetching';
import { parseArcaneJSON } from '@/sdk/http/json';

export const RemoteDataLimits = {
	maximumCollectionItems: 10_000,
	maximumEnvironments: 250,
	maximumTopologyNodes: 500,
	maximumTopologyEdges: 2_000,
	maximumUpdaterItems: 500,
	maximumUpdaterStatusIDs: 200,
	maximumTemplateRegistries: 500,
	maximumResponseBytes: 8 * 1_024 * 1_024,
	maximumInspectBytes: 4 * 1_024 * 1_024,
	maximumTemplateBytes: 2 * 1_024 * 1_024,
	maximumImageBytes: 5 * 1_024 * 1_024,
	maximumStreamLineBytes: 16 * 1_024,
	maximumLogBatchFrameBytes: 1_024 * 1_024,
	maximumTerminalFrameBytes: 256 * 1_024
} as const;

export function formatFileBytes(bytes: number): string {
	if (bytes === 0) return '0 KB';
	if (bytes === 1) return '1 byte';
	if (bytes < 1_000) return `${bytes} bytes`;
	const units = ['KB', 'MB', 'GB', 'TB', 'PB'];
	const digits = [0, 1, 2, 2, 2];
	let value = bytes / 1_000;
	let unit = 0;
	while (unit < units.length - 1 && Number(value.toFixed(digits[unit] ?? 2)) >= 1_000) {
		value /= 1_000;
		unit += 1;
	}
	const rounded = Number(value.toFixed(digits[unit] ?? 2)).toString();
	return `${rounded} ${units[unit]}`;
}

export type RemoteDataLimitErrorKind =
	| { kind: 'collectionTooLarge'; maximumItems: number }
	| { kind: 'responseTooLarge'; maximumBytes: number }
	| { kind: 'httpStatus'; status: number };

export class RemoteDataLimitError extends Error {
	readonly detail: RemoteDataLimitErrorKind;

	constructor(detail: RemoteDataLimitErrorKind) {
		super(RemoteDataLimitError.describe(detail));
		this.name = 'RemoteDataLimitError';
		this.detail = detail;
	}

	static collectionTooLarge(maximumItems: number) {
		return new RemoteDataLimitError({ kind: 'collectionTooLarge', maximumItems });
	}
	static responseTooLarge(maximumBytes: number) {
		return new RemoteDataLimitError({ kind: 'responseTooLarge', maximumBytes });
	}
	static httpStatus(status: number) {
		return new RemoteDataLimitError({ kind: 'httpStatus', status });
	}

	private static describe(detail: RemoteDataLimitErrorKind): string {
		switch (detail.kind) {
			case 'collectionTooLarge':
				return `The server returned more than the supported limit of ${detail.maximumItems} items.`;
			case 'responseTooLarge':
				return `The server response exceeded the ${formatFileBytes(detail.maximumBytes)} safety limit.`;
			case 'httpStatus':
				return `The server returned HTTP ${detail.status}.`;
		}
	}
}

const statusKinds: Readonly<Record<number, ArcaneErrorKind>> = {
	401: 'unauthorized',
	403: 'forbidden',
	404: 'notFound',
	409: 'conflict',
	429: 'rateLimited'
};

export function isHTTPStatusError(error: unknown, status: number): boolean {
	if (error instanceof ArcaneUnknownError) return error.statusCode === status;
	if (error instanceof ArcaneError && statusKinds[status] !== undefined)
		return error.kind === statusKinds[status];
	return (
		error instanceof RemoteDataLimitError &&
		error.detail.kind === 'httpStatus' &&
		error.detail.status === status
	);
}

const maximumErrorBodyBytes = 64 * 1_024;

async function readErrorBody(bytes: AsyncIterable<Uint8Array>): Promise<string> {
	const decoder = new TextDecoder();
	let text = '';
	let total = 0;
	for await (const chunk of bytes) {
		total += chunk.byteLength;
		text += decoder.decode(chunk, { stream: true });
		if (total >= maximumErrorBodyBytes) break;
	}
	return text + decoder.decode();
}

interface BoundedDataOptions {
	maximumBytes?: number;
	method?: string;
	body?: RequestBody;
	contentType?: string;
	authorized?: boolean;
	accept?: string;
	signal?: AbortSignal;
}

export async function boundedData(
	client: ArcaneClient,
	path: string,
	options: BoundedDataOptions = {}
): Promise<Uint8Array> {
	const deadline = linkSignals(options.signal, client.transport.timeoutMs);
	try {
		return await readBoundedData(client, path, { ...options, signal: deadline.signal });
	} catch (error) {
		if (deadline.timedOut()) throw ArcaneError.transport('The request timed out.');
		throw error;
	} finally {
		deadline.dispose();
	}
}

async function readBoundedData(
	client: ArcaneClient,
	path: string,
	options: BoundedDataOptions
): Promise<Uint8Array> {
	const maximumBytes = options.maximumBytes ?? RemoteDataLimits.maximumResponseBytes;
	const result = await client.transport.byteStream(path, {
		method: options.method ?? 'GET',
		body: options.body,
		contentType: options.contentType,
		accept: options.accept ?? 'application/json',
		authorized: options.authorized ?? true,
		signal: options.signal
	});
	const status = result.http.status;
	if (status < 200 || status >= 300) {
		const body = await readErrorBody(result.bytes).catch(() => '');
		result.cancel();
		if (body.trim() === '' && statusKinds[status] === undefined)
			throw RemoteDataLimitError.httpStatus(status);
		throw arcaneErrorFrom(status, body, result.http.headers);
	}
	const declared = Number(result.http.headers.get('content-length') ?? -1);
	if (declared > maximumBytes) {
		result.cancel();
		throw RemoteDataLimitError.responseTooLarge(maximumBytes);
	}
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		for await (const chunk of result.bytes) {
			total += chunk.byteLength;
			if (total > maximumBytes) throw RemoteDataLimitError.responseTooLarge(maximumBytes);
			chunks.push(chunk);
		}
	} catch (error) {
		result.cancel();
		throw error;
	}
	const data = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		data.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return data;
}

export async function boundedAPIResponse<T>(
	client: ArcaneClient,
	path: string,
	options: { maximumBytes?: number; decode?: (raw: unknown) => T; signal?: AbortSignal } = {}
): Promise<T> {
	const data = await boundedData(client, path, {
		maximumBytes: options.maximumBytes,
		signal: options.signal
	});
	const envelope = parseArcaneJSON(new TextDecoder().decode(data)) as { data: unknown };
	return options.decode ? options.decode(envelope.data) : (envelope.data as T);
}

export async function boundedDirectResponse<T>(
	client: ArcaneClient,
	path: string,
	options: { maximumBytes?: number; decode?: (raw: unknown) => T; signal?: AbortSignal } = {}
): Promise<T> {
	const data = await boundedData(client, path, {
		maximumBytes: options.maximumBytes,
		signal: options.signal
	});
	const raw = parseArcaneJSON(new TextDecoder().decode(data));
	return options.decode ? options.decode(raw) : (raw as T);
}

function codePointByteLength(codePoint: number): number {
	if (codePoint < 0x80) return 1;
	if (codePoint < 0x800) return 2;
	if (codePoint < 0x10000) return 3;
	return 4;
}

export function utf8ByteLength(text: string): number {
	let bytes = 0;
	for (let index = 0; index < text.length; index++) {
		const code = text.charCodeAt(index);
		if (code < 0x80) bytes += 1;
		else if (code < 0x800) bytes += 2;
		else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length) {
			const next = text.charCodeAt(index + 1);
			if (next >= 0xdc00 && next <= 0xdfff) {
				bytes += 4;
				index += 1;
			} else bytes += 3;
		} else bytes += 3;
	}
	return bytes;
}

const truncationMarker = '\n… output truncated …';
const truncationMarkerBytes = utf8ByteLength(truncationMarker);

export function boundedText(text: string, maximumBytes: number): string {
	if (maximumBytes <= 0) return '';
	if (text.length * 3 <= maximumBytes || utf8ByteLength(text) <= maximumBytes) return text;
	const contentLimit = Math.max(0, maximumBytes - truncationMarkerBytes);
	let used = 0;
	let end = 0;
	for (const character of text) {
		const bytes = codePointByteLength(character.codePointAt(0) ?? 0);
		if (used + bytes > contentLimit) break;
		used += bytes;
		end += character.length;
	}
	return text.slice(0, end) + truncationMarker;
}

export function nonnegative(value: number, maximum = 1_000_000_000): number {
	return Math.min(Math.max(value, 0), maximum);
}

export function saturatingAdd(lhs: number, rhs: number, maximum = 1_000_000_000): number {
	return Math.min(nonnegative(lhs, maximum) + nonnegative(rhs, maximum), maximum);
}
