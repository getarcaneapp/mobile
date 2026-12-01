import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

import { GitOpsSyncDetails } from '../gitops-sync-details';

describe('GitOpsSyncDetails', () => {
	it('keeps bidirectional mode and its backup state', () => {
		const sync = GitOpsSyncDetails.fromValues(
			{
				mode: 'bidirectional',
				backupState: 'needs_attention',
				backupFailureReason: 'conflict',
				lastSyncStatus: 'success',
				lastSyncError: 'remote changed'
			},
			'sync-1'
		);
		assert.equal(sync.mode, 'bidirectional');
		assert.equal(GitOpsSyncDetails.pushesToGit(sync), true);
		assert.equal(GitOpsSyncDetails.isBackup(sync), false);
		assert.equal(GitOpsSyncDetails.statusPresentation(sync).label, 'Needs Attention');
		assert.equal(GitOpsSyncDetails.visibleError(sync), 'remote changed');
	});

	it('treats unknown modes as deploy', () => {
		const sync = GitOpsSyncDetails.fromValues({ mode: 'other' }, 'sync-1');
		assert.equal(sync.mode, 'deploy');
		assert.equal(GitOpsSyncDetails.pushesToGit(sync), false);
	});

	it('prefers the repository provider for commit links', () => {
		assert.equal(
			GitOpsSyncDetails.commitURLFor('https://git.example.com/team/app.git', 'abc123', 'bitbucket'),
			'https://git.example.com/team/app/commits/abc123'
		);
		assert.equal(
			GitOpsSyncDetails.commitURLFor('https://git.example.com/team/app.git', 'abc123', 'gitlab'),
			'https://git.example.com/team/app/-/commit/abc123'
		);
		assert.equal(
			GitOpsSyncDetails.commitURLFor('https://gitlab.com/team/app.git', 'abc123'),
			'https://gitlab.com/team/app/-/commit/abc123'
		);
	});

	it('reads the provider from the nested repository', () => {
		const sync = GitOpsSyncDetails.fromValues(
			{
				lastSyncCommit: 'abc123',
				repository: { url: 'https://git.example.com/team/app', provider: 'gitlab' }
			},
			'sync-1'
		);
		assert.equal(
			GitOpsSyncDetails.commitURL(sync),
			'https://git.example.com/team/app/-/commit/abc123'
		);
	});
});
