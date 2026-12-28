import { DownloadTask, type File } from 'expo-file-system';

import type { ArcaneAuthorizedRequest } from '@/sdk/client/ArcaneTransport';
import {
	arcaneErrorFrom,
	CancellationError,
	isAbortError,
	normalizedTransportError
} from '@/sdk/errors/ArcaneError';
import { networkError, throwIfAborted } from '@/sdk/http/fetching';

function downloadError(task: DownloadTask, error: unknown): unknown {
	const { status, headers } = task.response;
	if (status === null) return normalizedTransportError(networkError(error));
	if (status < 200 || status >= 300) return arcaneErrorFrom(status, '', new Headers(headers));
	return error;
}

export async function downloadFile(
	request: ArcaneAuthorizedRequest,
	destination: File,
	signal?: AbortSignal
): Promise<File> {
	throwIfAborted(signal);
	const task = new DownloadTask(request.url, destination, {
		headers: request.headers,
		sessionType: 'foreground',
		signal
	});
	let onAbort: (() => void) | undefined;
	const aborted = new Promise<never>((_, reject) => {
		onAbort = () => reject(new CancellationError());
		signal?.addEventListener('abort', onAbort, { once: true });
	});
	try {
		const file = await Promise.race([task.downloadAsync(), aborted]);
		throwIfAborted(signal);
		if (!file) throw new CancellationError();
		return file;
	} catch (error) {
		if (signal?.aborted || isAbortError(error)) throw new CancellationError();
		throw downloadError(task, error);
	} finally {
		if (onAbort) signal?.removeEventListener('abort', onAbort);
		task.release();
	}
}
