import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	composeFileDraftKey,
	createComposeDraftStore,
	draftAccountID,
	envFileDraftKey,
	makeCreateDraftScope,
	makeProjectDraftScope,
	managedFileDraftKey,
	type DraftStorageAdapter
} from '../model/compose-draft-store';

function makeMemoryAdapter(): DraftStorageAdapter & { data: Map<string, string> } {
	const data = new Map<string, string>();
	return {
		data,
		getString: (key) => data.get(key),
		set: (key, value) => {
			data.set(key, value);
		},
		remove: (key) => {
			data.delete(key);
		}
	};
}

describe('ComposeDraftStore', () => {
	const scopeA = makeProjectDraftScope('https://a.example.com:443', 'user-1', '0', 'proj-1')!;
	const scopeOtherServer = makeProjectDraftScope(
		'https://b.example.com:443',
		'user-1',
		'0',
		'proj-1'
	)!;
	const scopeOtherAccount = makeProjectDraftScope(
		'https://a.example.com:443',
		'user-2',
		'0',
		'proj-1'
	)!;
	const scopeOtherEnv = makeProjectDraftScope(
		'https://a.example.com:443',
		'user-1',
		'1',
		'proj-1'
	)!;
	const scopeOtherProject = makeProjectDraftScope(
		'https://a.example.com:443',
		'user-1',
		'0',
		'proj-2'
	)!;

	it('isolates drafts by server origin, account, environment, project, and file', () => {
		const adapter = makeMemoryAdapter();
		const store = createComposeDraftStore({ adapter, now: () => 1_000 });

		assert.equal(store.saveFileDraft(scopeA, composeFileDraftKey, 'services:\n  web:\n'), true);
		assert.equal(store.saveFileDraft(scopeA, envFileDraftKey, 'FOO=bar\n'), true);
		assert.equal(
			store.saveFileDraft(scopeA, managedFileDraftKey('override.yml'), 'services: {}\n'),
			true
		);
		assert.equal(
			store.saveFileDraft(scopeOtherServer, composeFileDraftKey, 'services:\n  other-server:\n'),
			true
		);
		assert.equal(
			store.saveFileDraft(scopeOtherAccount, composeFileDraftKey, 'services:\n  other-account:\n'),
			true
		);
		assert.equal(
			store.saveFileDraft(scopeOtherEnv, composeFileDraftKey, 'services:\n  other-env:\n'),
			true
		);
		assert.equal(
			store.saveFileDraft(scopeOtherProject, composeFileDraftKey, 'services:\n  other-proj:\n'),
			true
		);

		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey)?.content, 'services:\n  web:\n');
		assert.equal(store.getFileDraft(scopeA, envFileDraftKey)?.content, 'FOO=bar\n');
		assert.equal(
			store.getFileDraft(scopeA, managedFileDraftKey('override.yml'))?.content,
			'services: {}\n'
		);
		assert.equal(
			store.getFileDraft(scopeOtherServer, composeFileDraftKey)?.content,
			'services:\n  other-server:\n'
		);
		assert.equal(
			store.getFileDraft(scopeOtherAccount, composeFileDraftKey)?.content,
			'services:\n  other-account:\n'
		);
		assert.equal(
			store.getFileDraft(scopeOtherEnv, composeFileDraftKey)?.content,
			'services:\n  other-env:\n'
		);
		assert.equal(
			store.getFileDraft(scopeOtherProject, composeFileDraftKey)?.content,
			'services:\n  other-proj:\n'
		);

		assert.deepEqual(Object.keys(store.listProjectFileDrafts(scopeA)).sort(), [
			composeFileDraftKey,
			envFileDraftKey,
			managedFileDraftKey('override.yml')
		]);
	});

	it('clears drafts on remove and clearProjectDrafts without affecting other scopes', () => {
		const adapter = makeMemoryAdapter();
		const store = createComposeDraftStore({ adapter, now: () => 2_000 });

		store.saveFileDraft(scopeA, composeFileDraftKey, 'compose-a');
		store.saveFileDraft(scopeA, envFileDraftKey, 'env-a');
		store.saveFileDraft(scopeOtherProject, composeFileDraftKey, 'compose-b');

		store.removeFileDraft(scopeA, envFileDraftKey);
		assert.equal(store.getFileDraft(scopeA, envFileDraftKey), undefined);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey)?.content, 'compose-a');

		store.clearProjectDrafts(scopeA);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey), undefined);
		assert.equal(store.getFileDraft(scopeOtherProject, composeFileDraftKey)?.content, 'compose-b');

		store.clearProjectDrafts(scopeOtherProject);
		assert.equal(adapter.data.size, 0);
	});

	it('persists and clears create-project drafts scoped by server, account, and environment', () => {
		const adapter = makeMemoryAdapter();
		const store = createComposeDraftStore({ adapter, now: () => 3_000 });
		const createA = makeCreateDraftScope('https://a.example.com:443', 'user-1', '0')!;
		const createB = makeCreateDraftScope('https://a.example.com:443', 'user-2', '0')!;

		assert.equal(
			store.saveCreateProjectDraft(createA, {
				name: 'my-app',
				compose: 'services:\n  app:\n    image: nginx\n',
				environment: 'PORT=8080\n'
			}),
			true
		);
		assert.equal(store.getCreateProjectDraft(createB), undefined);
		assert.deepEqual(store.getCreateProjectDraft(createA), {
			name: 'my-app',
			compose: 'services:\n  app:\n    image: nginx\n',
			environment: 'PORT=8080\n',
			updatedAt: 3_000
		});

		store.clearCreateProjectDraft(createA);
		assert.equal(store.getCreateProjectDraft(createA), undefined);
		assert.equal(adapter.data.size, 0);
	});

	it('enforces per-draft size cap and removes stale smaller draft', () => {
		const adapter = makeMemoryAdapter();
		const store = createComposeDraftStore({
			adapter,
			maxDraftBytes: 64,
			maxTotalBytes: 4096,
			now: () => 4_000
		});

		assert.equal(store.saveFileDraft(scopeA, composeFileDraftKey, 'small'), true);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey)?.content, 'small');

		assert.equal(store.saveFileDraft(scopeA, composeFileDraftKey, 'x'.repeat(100)), false);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey), undefined);
	});

	it('evicts oldest drafts when total size cap is exceeded', () => {
		const adapter = makeMemoryAdapter();
		let tick = 100;
		const store = createComposeDraftStore({
			adapter,
			maxDraftBytes: 512,
			maxTotalBytes: 600,
			now: () => {
				tick += 10;
				return tick;
			}
		});

		assert.equal(store.saveFileDraft(scopeA, composeFileDraftKey, 'a'.repeat(160)), true);
		assert.equal(
			store.saveFileDraft(scopeOtherProject, composeFileDraftKey, 'b'.repeat(160)),
			true
		);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey), undefined);
		assert.equal(
			store.getFileDraft(scopeOtherProject, composeFileDraftKey)?.content,
			'b'.repeat(160)
		);
	});

	it('recovers cleanly from corrupt stored JSON and validates scope helpers', () => {
		const adapter = makeMemoryAdapter();
		adapter.data.set('test.key', '{broken json');
		const store = createComposeDraftStore({ adapter, storageKey: 'test.key' });

		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey), undefined);
		assert.equal(store.saveFileDraft(scopeA, composeFileDraftKey, 'ok'), true);
		assert.equal(store.getFileDraft(scopeA, composeFileDraftKey)?.content, 'ok');

		assert.equal(draftAccountID(undefined, false), undefined);
		assert.equal(draftAccountID(undefined, true), 'demo');
		assert.equal(draftAccountID({ id: 'u1', username: 'alice' }, false), 'u1');
		assert.equal(draftAccountID({ username: 'alice' }, false), 'alice');
		assert.equal(makeCreateDraftScope(undefined, 'u1', '0'), undefined);
		assert.equal(makeProjectDraftScope('https://a.example.com:443', 'u1', '0', ''), undefined);
	});
});
