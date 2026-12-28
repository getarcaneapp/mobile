import { File } from 'expo-file-system';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { friendlyErrorMessage, isCancellation } from '@/core/errors';

import { downloadFile } from '../download-file';

type Outcome = {
	status: number | null;
	headers?: Record<string, string>;
	error?: Error;
	pending?: boolean;
};

const native = vi.hoisted(() => ({
	outcome: { status: 200 } as Outcome,
	released: 0,
	calls: [] as { url: string; options: Record<string, unknown> }[]
}));

vi.mock('expo-file-system', () => {
	class File {
		constructor(readonly uri: string) {}
	}
	class DownloadTask {
		constructor(
			url: string,
			private readonly destination: File,
			options: Record<string, unknown>
		) {
			native.calls.push({ url, options });
		}
		get response() {
			return { status: native.outcome.status, headers: native.outcome.headers ?? {} };
		}
		async downloadAsync() {
			if (native.outcome.pending) return new Promise<never>(() => {});
			if (native.outcome.error) throw native.outcome.error;
			return this.destination;
		}
		release() {
			native.released += 1;
		}
	}
	return { DownloadTask, File };
});

const request = { url: 'https://arcane.test/file', headers: { Authorization: 'Bearer token' } };
const destination = new File('file:///cache/archive.tar');

const failure = async (outcome: Outcome) => {
	native.outcome = outcome;
	return downloadFile(request, destination).then(
		() => {
			throw new Error('Expected a rejection');
		},
		(error: unknown) => error
	);
};

beforeEach(() => {
	native.outcome = { status: 200 };
	native.released = 0;
	native.calls = [];
});

describe('downloadFile', () => {
	it('sends the authorized request in a foreground session', async () => {
		await expect(downloadFile(request, destination)).resolves.toBe(destination);
		expect(native.calls).toEqual([
			{
				url: request.url,
				options: { headers: request.headers, sessionType: 'foreground', signal: undefined }
			}
		]);
		expect(native.released).toBe(1);
	});

	it.each([
		[401, 'Not signed in'],
		[403, "You don't have permission to do that"],
		[404, 'Not found'],
		[500, 'Server error']
	])('turns HTTP %i into an Arcane error', async (status, message) => {
		const error = await failure({ status, error: new Error(`HTTP ${status}`) });
		expect(friendlyErrorMessage(error)).toBe(message);
		expect(native.released).toBe(1);
	});

	it('reads Retry-After from the response headers', async () => {
		const error = await failure({
			status: 429,
			headers: { 'retry-after': '12' },
			error: new Error('HTTP 429')
		});
		expect(friendlyErrorMessage(error)).toBe('Rate limited — retry in 12s');
	});

	it('explains a connection that never got a response', async () => {
		const error = await failure({
			status: null,
			error: new Error('Unable to download a file: Could not connect to the server.')
		});
		expect(friendlyErrorMessage(error)).toBe(
			"Can't reach the server — check the address and that it's running."
		);
	});

	it('keeps the reason when saving a good response fails', async () => {
		const error = new Error('No space left on device');
		await expect(failure({ status: 200, error })).resolves.toBe(error);
	});

	it('settles as cancelled even when the native task never does', async () => {
		native.outcome = { status: null, pending: true };
		const controller = new AbortController();
		const download = downloadFile(request, destination, controller.signal);
		controller.abort();
		const error = await download.catch((reason: unknown) => reason);
		expect(isCancellation(error)).toBe(true);
		expect(native.released).toBe(1);
	});

	it('does not start after an abort', async () => {
		const error = await downloadFile(request, destination, AbortSignal.abort()).catch(
			(reason: unknown) => reason
		);
		expect(isCancellation(error)).toBe(true);
		expect(native.calls).toEqual([]);
	});
});
