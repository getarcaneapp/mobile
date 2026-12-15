export type DraftStorageAdapter = {
	getString: (key: string) => string | undefined;
	set: (key: string, value: string) => void;
	remove: (key: string) => void;
};

export type CreateDraftScope = {
	serverOrigin: string;
	accountID: string;
	envID: string;
};

export type ProjectDraftScope = CreateDraftScope & {
	projectID: string;
};

export type SavedFileDraft = {
	content: string;
	updatedAt: number;
};

export type SavedCreateProjectDraft = {
	name: string;
	compose: string;
	environment: string;
	updatedAt: number;
};

type StoredEntry =
	| {
			kind: 'file';
			serverOrigin: string;
			accountID: string;
			envID: string;
			projectID: string;
			fileKey: string;
			content: string;
			updatedAt: number;
	  }
	| {
			kind: 'create';
			serverOrigin: string;
			accountID: string;
			envID: string;
			name: string;
			compose: string;
			environment: string;
			updatedAt: number;
	  };

type StoredDraftMap = {
	version: 1;
	entries: Record<string, StoredEntry>;
};

export const defaultMaxDraftBytes = 256 * 1024;
export const defaultMaxTotalDraftBytes = 1024 * 1024;

const encoder = new TextEncoder();

export function utf8ByteLength(text: string): number {
	return encoder.encode(text).byteLength;
}

export function draftAccountID(
	user: { id?: string; username?: string } | undefined,
	isDemoActive: boolean
): string | undefined {
	if (user?.id) return user.id;
	if (user?.username) return user.username;
	if (isDemoActive) return 'demo';
	return undefined;
}

export function makeCreateDraftScope(
	serverOrigin: string | undefined,
	accountID: string | undefined,
	envID: string
): CreateDraftScope | undefined {
	if (!serverOrigin || !accountID) return undefined;
	return { serverOrigin, accountID, envID };
}

export function makeProjectDraftScope(
	serverOrigin: string | undefined,
	accountID: string | undefined,
	envID: string,
	projectID: string
): ProjectDraftScope | undefined {
	if (!serverOrigin || !accountID || !projectID) return undefined;
	return { serverOrigin, accountID, envID, projectID };
}

export const composeFileDraftKey = 'compose';
export const envFileDraftKey = 'env';
export const managedFileDraftKey = (relativePath: string) => `managed:${relativePath}`;

function fileEntryKey(scope: ProjectDraftScope, fileKey: string): string {
	return JSON.stringify([
		'file',
		scope.serverOrigin,
		scope.accountID,
		scope.envID,
		scope.projectID,
		fileKey
	]);
}

function createEntryKey(scope: CreateDraftScope): string {
	return JSON.stringify(['create', scope.serverOrigin, scope.accountID, scope.envID]);
}

function isStoredEntry(value: unknown): value is StoredEntry {
	if (typeof value !== 'object' || value === null) return false;
	const record = value as Record<string, unknown>;
	if (
		typeof record.serverOrigin !== 'string' ||
		typeof record.accountID !== 'string' ||
		typeof record.envID !== 'string' ||
		typeof record.updatedAt !== 'number' ||
		!Number.isFinite(record.updatedAt)
	) {
		return false;
	}
	if (record.kind === 'file') {
		return (
			typeof record.projectID === 'string' &&
			typeof record.fileKey === 'string' &&
			typeof record.content === 'string'
		);
	}
	if (record.kind === 'create') {
		return (
			typeof record.name === 'string' &&
			typeof record.compose === 'string' &&
			typeof record.environment === 'string'
		);
	}
	return false;
}

function readEntries(
	adapter: DraftStorageAdapter,
	storageKey: string
): Record<string, StoredEntry> {
	const raw = adapter.getString(storageKey);
	if (!raw) return {};
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return {};
	}
	if (typeof parsed !== 'object' || parsed === null) return {};
	const map = parsed as { version?: unknown; entries?: unknown };
	if (map.version !== 1 || typeof map.entries !== 'object' || map.entries === null) return {};
	const out: Record<string, StoredEntry> = {};
	for (const [key, entry] of Object.entries(map.entries as Record<string, unknown>)) {
		if (isStoredEntry(entry)) out[key] = entry;
	}
	return out;
}

function writeEntries(
	adapter: DraftStorageAdapter,
	storageKey: string,
	entries: Record<string, StoredEntry>,
	maxTotalBytes: number,
	protectedKey?: string
) {
	const keys = Object.keys(entries);
	if (keys.length === 0) {
		try {
			adapter.remove(storageKey);
		} catch {}
		return;
	}
	let serialized = JSON.stringify({ version: 1, entries } satisfies StoredDraftMap);
	while (utf8ByteLength(serialized) > maxTotalBytes) {
		let oldestKey: string | undefined;
		let oldestTime = Infinity;
		for (const [key, entry] of Object.entries(entries)) {
			if (key === protectedKey) continue;
			if (entry.updatedAt < oldestTime) {
				oldestTime = entry.updatedAt;
				oldestKey = key;
			}
		}
		if (!oldestKey) {
			if (protectedKey && entries[protectedKey]) delete entries[protectedKey];
			else break;
		} else {
			delete entries[oldestKey];
		}
		if (Object.keys(entries).length === 0) {
			try {
				adapter.remove(storageKey);
			} catch {}
			return;
		}
		serialized = JSON.stringify({ version: 1, entries } satisfies StoredDraftMap);
	}
	try {
		adapter.set(storageKey, serialized);
	} catch {}
}

export type ComposeDraftStoreOptions = {
	adapter: DraftStorageAdapter;
	storageKey?: string;
	maxDraftBytes?: number;
	maxTotalBytes?: number;
	now?: () => number;
};

export function createComposeDraftStore(options: ComposeDraftStoreOptions) {
	const adapter = options.adapter;
	const storageKey = options.storageKey ?? 'arcane.composeDrafts';
	const maxDraftBytes = options.maxDraftBytes ?? defaultMaxDraftBytes;
	const maxTotalBytes = options.maxTotalBytes ?? defaultMaxTotalDraftBytes;
	const now = options.now ?? (() => Date.now());

	return {
		getFileDraft(scope: ProjectDraftScope, fileKey: string): SavedFileDraft | undefined {
			const entries = readEntries(adapter, storageKey);
			const entry = entries[fileEntryKey(scope, fileKey)];
			if (!entry || entry.kind !== 'file') return undefined;
			return { content: entry.content, updatedAt: entry.updatedAt };
		},

		listProjectFileDrafts(scope: ProjectDraftScope): Record<string, SavedFileDraft> {
			const entries = readEntries(adapter, storageKey);
			const result: Record<string, SavedFileDraft> = {};
			for (const entry of Object.values(entries)) {
				if (
					entry.kind === 'file' &&
					entry.serverOrigin === scope.serverOrigin &&
					entry.accountID === scope.accountID &&
					entry.envID === scope.envID &&
					entry.projectID === scope.projectID
				) {
					result[entry.fileKey] = { content: entry.content, updatedAt: entry.updatedAt };
				}
			}
			return result;
		},

		saveFileDraft(scope: ProjectDraftScope, fileKey: string, content: string): boolean {
			const key = fileEntryKey(scope, fileKey);
			const entries = readEntries(adapter, storageKey);
			if (utf8ByteLength(content) > maxDraftBytes) {
				if (key in entries) {
					delete entries[key];
					writeEntries(adapter, storageKey, entries, maxTotalBytes);
				}
				return false;
			}
			entries[key] = {
				kind: 'file',
				serverOrigin: scope.serverOrigin,
				accountID: scope.accountID,
				envID: scope.envID,
				projectID: scope.projectID,
				fileKey,
				content,
				updatedAt: now()
			};
			writeEntries(adapter, storageKey, entries, maxTotalBytes, key);
			return key in entries;
		},

		removeFileDraft(scope: ProjectDraftScope, fileKey: string): void {
			const key = fileEntryKey(scope, fileKey);
			const entries = readEntries(adapter, storageKey);
			if (!(key in entries)) return;
			delete entries[key];
			writeEntries(adapter, storageKey, entries, maxTotalBytes);
		},

		clearProjectDrafts(scope: ProjectDraftScope): void {
			const entries = readEntries(adapter, storageKey);
			let changed = false;
			for (const [key, entry] of Object.entries(entries)) {
				if (
					entry.kind === 'file' &&
					entry.serverOrigin === scope.serverOrigin &&
					entry.accountID === scope.accountID &&
					entry.envID === scope.envID &&
					entry.projectID === scope.projectID
				) {
					delete entries[key];
					changed = true;
				}
			}
			if (changed) writeEntries(adapter, storageKey, entries, maxTotalBytes);
		},

		getCreateProjectDraft(scope: CreateDraftScope): SavedCreateProjectDraft | undefined {
			const entries = readEntries(adapter, storageKey);
			const entry = entries[createEntryKey(scope)];
			if (!entry || entry.kind !== 'create') return undefined;
			return {
				name: entry.name,
				compose: entry.compose,
				environment: entry.environment,
				updatedAt: entry.updatedAt
			};
		},

		saveCreateProjectDraft(
			scope: CreateDraftScope,
			draft: { name: string; compose: string; environment: string }
		): boolean {
			const key = createEntryKey(scope);
			const entries = readEntries(adapter, storageKey);
			const size =
				utf8ByteLength(draft.name) +
				utf8ByteLength(draft.compose) +
				utf8ByteLength(draft.environment);
			if (size > maxDraftBytes) {
				if (key in entries) {
					delete entries[key];
					writeEntries(adapter, storageKey, entries, maxTotalBytes);
				}
				return false;
			}
			entries[key] = {
				kind: 'create',
				serverOrigin: scope.serverOrigin,
				accountID: scope.accountID,
				envID: scope.envID,
				name: draft.name,
				compose: draft.compose,
				environment: draft.environment,
				updatedAt: now()
			};
			writeEntries(adapter, storageKey, entries, maxTotalBytes, key);
			return key in entries;
		},

		clearCreateProjectDraft(scope: CreateDraftScope): void {
			const key = createEntryKey(scope);
			const entries = readEntries(adapter, storageKey);
			if (!(key in entries)) return;
			delete entries[key];
			writeEntries(adapter, storageKey, entries, maxTotalBytes);
		}
	};
}
