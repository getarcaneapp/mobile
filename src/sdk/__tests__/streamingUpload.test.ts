import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { CancellationError } from '../errors/ArcaneError';
import type { FetchLike } from '../http/fetching';
import { makeMultipartFormData } from '../http/multipart';
import { withStreamingUploads } from '../http/streaming-upload';

type UploadCall = { uri: string; url: string; options: Record<string, unknown> };

const existing = new Set<string>();
const uploads: UploadCall[] = [];
let upload: (signal?: AbortSignal) => Promise<{ status: number; headers: object; body: string }>;

class Entry {
	readonly uri: string;
	constructor(...parts: (string | Entry)[]) {
		this.uri = parts
			.map((part) => (typeof part === 'string' ? part : part.uri))
			.map((part, index) => (index === 0 ? part : encodeURIComponent(part)))
			.join('/');
	}
	get name() {
		return decodeURIComponent(this.uri.slice(this.uri.lastIndexOf('/') + 1));
	}
	get exists() {
		return existing.has(this.uri);
	}
	create() {
		existing.add(this.uri);
	}
	delete() {
		for (const uri of existing) if (uri.startsWith(this.uri)) existing.delete(uri);
	}
	async copy(target: Entry) {
		if (!this.exists) throw new Error('Missing source');
		existing.add(target.uri);
	}
	async upload(url: string, options: Record<string, unknown>) {
		uploads.push({ uri: this.uri, url, options });
		return upload(options.signal as AbortSignal | undefined);
	}
}

const fileSystem = {
	File: Entry,
	Directory: Entry,
	Paths: { cache: new Entry('file:///cache') },
	UploadType: { BINARY_CONTENT: 0, MULTIPART: 1 }
} as unknown as typeof import('expo-file-system');

const base = vi.fn<FetchLike>();
const send = withStreamingUploads(base, () => fileSystem);
const form = (uri: string, filename: string) =>
	makeMultipartFormData({ kind: 'volume-backup' }, [
		{ fieldName: 'file', filename, contentType: 'application/gzip', uri }
	]);

vi.stubGlobal(
	'FormData',
	class extends FormData {
		private readonly parts: [string, unknown][] = [];
		override append(name: string, value: unknown) {
			this.parts.push([name, value]);
		}
		override entries() {
			return this.parts[Symbol.iterator]() as never;
		}
	}
);

beforeEach(() => {
	existing.clear();
	uploads.length = 0;
	base.mockReset();
	upload = async () => ({ status: 201, headers: { 'x-id': '7' }, body: '{"ok":true}' });
});

describe('withStreamingUploads', () => {
	it('uploads a file in place when its name already matches', async () => {
		existing.add('file:///docs/my%20backup.tar.gz');
		const result = await send('https://arcane.test/uploads', {
			method: 'post',
			headers: { Authorization: 'Bearer token', 'content-type': 'multipart/form-data' },
			body: form('file:///docs/my%20backup.tar.gz', 'my backup.tar.gz')
		});
		expect(uploads).toEqual([
			{
				uri: 'file:///docs/my%20backup.tar.gz',
				url: 'https://arcane.test/uploads',
				options: {
					httpMethod: 'POST',
					uploadType: 1,
					fieldName: 'file',
					mimeType: 'application/gzip',
					parameters: { kind: 'volume-backup' },
					headers: { Authorization: 'Bearer token' },
					sessionType: 'foreground',
					signal: undefined
				}
			}
		]);
		expect(result.status).toBe(201);
		expect(result.headers.get('X-Id')).toBe('7');
		await expect(result.text()).resolves.toBe('{"ok":true}');
		expect(new TextDecoder().decode(await result.arrayBuffer())).toBe('{"ok":true}');
	});

	it('stages a file under the requested name and removes the copy', async () => {
		existing.add('content://picker/document/42');
		await send('https://arcane.test/uploads', {
			method: 'PUT',
			body: form('content://picker/document/42', 'data/backup 50%.tar.gz')
		});
		expect(uploads[0]?.uri).toMatch(/^file:\/\/\/cache\/arcane-upload-.+\/data_backup%2050%25/);
		expect([...existing]).toEqual(['content://picker/document/42']);
	});

	it('removes the copy when the upload fails and reports a network error', async () => {
		existing.add('content://picker/document/42');
		upload = async () => {
			throw new Error('Unable to upload a file: Connection reset');
		};
		await expect(
			send('https://arcane.test/uploads', {
				method: 'POST',
				body: form('content://picker/document/42', 'backup.tar.gz')
			})
		).rejects.toThrow(new TypeError('The network connection was lost.'));
		expect([...existing]).toEqual(['content://picker/document/42']);
	});

	it('reports an aborted upload as cancelled', async () => {
		existing.add('file:///docs/a.txt');
		const controller = new AbortController();
		upload = (signal) =>
			new Promise((_, reject) => {
				signal?.addEventListener('abort', () => reject(new Error('Upload cancelled')));
			});
		const pending = send('https://arcane.test/uploads', {
			method: 'POST',
			body: form('file:///docs/a.txt', 'a.txt'),
			signal: controller.signal
		});
		await Promise.resolve();
		controller.abort();
		await expect(pending).rejects.toBeInstanceOf(CancellationError);
	});

	it('passes other requests through', async () => {
		await send('https://arcane.test/app/version', { method: 'GET' });
		await send('https://arcane.test/projects', { method: 'POST', body: '{}' });
		expect(base).toHaveBeenCalledTimes(2);
		expect(uploads).toEqual([]);
	});
});
