import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	changedSince,
	draftPersistence,
	nextNavigationPath,
	pathShowing
} from '../project-files-model';

describe('nextNavigationPath', () => {
	it('pushes a newly created file over the file list', () => {
		assert.deepEqual(nextNavigationPath([], 'files', 'files', 'file:notes.txt'), [
			'file:notes.txt'
		]);
	});

	it('replaces an open file when it is renamed', () => {
		assert.deepEqual(
			nextNavigationPath(['folder:config', 'file:a.txt'], 'files', 'file:a.txt', 'file:b.txt'),
			['folder:config', 'file:b.txt']
		);
	});

	it('returns to the root when the selection goes back to it', () => {
		assert.deepEqual(nextNavigationPath(['file:a.txt'], 'files', 'file:a.txt', 'files'), []);
	});

	it('leaves the path alone when nothing changed', () => {
		const path = ['file:a.txt'];
		assert.equal(nextNavigationPath(path, 'files', 'file:a.txt', 'file:a.txt'), path);
	});
});

describe('pathShowing', () => {
	it('reopens a destination that was left with back', () => {
		assert.deepEqual(pathShowing([], 'files', 'compose'), ['compose']);
	});

	it('goes back to a destination already in the path', () => {
		assert.deepEqual(pathShowing(['compose', 'file:a.txt'], 'files', 'compose'), ['compose']);
		assert.deepEqual(pathShowing(['compose'], 'files', 'files'), []);
	});

	it('keeps the path when the destination is already showing', () => {
		const path = ['compose'];
		assert.equal(pathShowing(path, 'files', 'compose'), path);
	});
});

describe('changedSince', () => {
	it('keeps edits and files loaded after a reload started and drops the rest', () => {
		assert.deepEqual(
			changedSince(
				{ 'edited.yml': 'new', 'saved.yml': 'same', 'opened.yml': 'loaded' },
				{ 'edited.yml': 'old', 'saved.yml': 'same' }
			),
			{ 'edited.yml': 'new', 'opened.yml': 'loaded' }
		);
	});
});

describe('draftPersistence', () => {
	it('never touches a saved draft that is still waiting to be restored', () => {
		assert.equal(draftPersistence({ hasPending: true, hasChanges: true }), 'keep');
		assert.equal(draftPersistence({ hasPending: true, hasChanges: false }), 'keep');
	});

	it('saves edits and removes drafts that match the server', () => {
		assert.equal(draftPersistence({ hasPending: false, hasChanges: true }), 'save');
		assert.equal(draftPersistence({ hasPending: false, hasChanges: false }), 'remove');
	});
});
