import {
	networkError,
	throwIfAborted,
	type FetchInitLike,
	type FetchLike,
	type FetchResponseLike
} from './fetching';
import { encodeUTF8 } from './json';
import { singleURIPartUpload } from './multipart';

type ExpoFileSystem = typeof import('expo-file-system');
type StagedFile = { file: InstanceType<ExpoFileSystem['File']>; cleanup: () => void };

const uploadMethods = new Set(['POST', 'PUT', 'PATCH']);

let stagedUploads = 0;

async function stagedFile(
	{ Directory, File, Paths }: ExpoFileSystem,
	uri: string,
	filename: string
): Promise<StagedFile> {
	const source = new File(uri);
	if (uri.startsWith('file:') && source.name === filename)
		return { file: source, cleanup: () => undefined };
	stagedUploads += 1;
	const directory = new Directory(Paths.cache, `arcane-upload-${Date.now()}-${stagedUploads}`);
	const cleanup = () => {
		try {
			if (directory.exists) directory.delete();
		} catch {}
	};
	try {
		directory.create({ intermediates: true, idempotent: true });
		const file = new File(directory, filename.replaceAll('/', '_'));
		await source.copy(file);
		if (!file.exists) throw new Error(`Couldn't read "${filename}" for upload.`);
		return { file, cleanup };
	} catch (error) {
		cleanup();
		throw error;
	}
}

function response(
	url: string,
	status: number,
	headers: Record<string, string>,
	body: string
): FetchResponseLike {
	return {
		status,
		url,
		headers: new Headers(headers),
		body: null,
		text: async () => body,
		arrayBuffer: async () => {
			const bytes = encodeUTF8(body);
			return bytes.buffer.slice(
				bytes.byteOffset,
				bytes.byteOffset + bytes.byteLength
			) as ArrayBuffer;
		}
	};
}

export function withStreamingUploads(
	base: FetchLike,
	loadFileSystem: () => ExpoFileSystem = () => require('expo-file-system') as ExpoFileSystem
): FetchLike {
	return async (input: string, init?: FetchInitLike) => {
		const method = (init?.method ?? 'GET').toUpperCase();
		const upload = uploadMethods.has(method) ? singleURIPartUpload(init?.body) : undefined;
		if (!upload) return base(input, init);

		const signal = init?.signal;
		throwIfAborted(signal);
		const headers = Object.fromEntries(
			Object.entries(init?.headers ?? {}).filter(([name]) => name.toLowerCase() !== 'content-type')
		);
		const fileSystem = loadFileSystem();
		const { file, cleanup } = await stagedFile(fileSystem, upload.uri, upload.filename);
		try {
			const result = await file.upload(input, {
				httpMethod: method as 'POST' | 'PUT' | 'PATCH',
				uploadType: fileSystem.UploadType.MULTIPART,
				fieldName: upload.fieldName,
				mimeType: upload.type,
				parameters: upload.fields,
				headers,
				sessionType: 'foreground',
				signal
			});
			throwIfAborted(signal);
			return response(input, result.status, result.headers, result.body);
		} catch (error) {
			throwIfAborted(signal);
			throw networkError(error);
		} finally {
			cleanup();
		}
	};
}
