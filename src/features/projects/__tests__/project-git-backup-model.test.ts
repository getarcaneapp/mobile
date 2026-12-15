import { describe, expect, it } from 'vite-plus/test';

import {
	projectGitAccess,
	projectGitBackupTitle,
	projectGitPaths,
	projectGitSync
} from '../project-git-backup-model';

describe('project Git backup', () => {
	const project = { id: 'p1', gitOpsManagedBy: 's1', gitOpsSyncMode: 'bidirectional' };
	it('hides Git controls for deploy and unknown owners', () => {
		expect(projectGitBackupTitle({})).toBe('Git Backup');
		expect(projectGitBackupTitle(project)).toBe('Git Sync');
		expect(projectGitBackupTitle({ ...project, gitOpsSyncMode: 'deploy' })).toBeUndefined();
		expect(projectGitBackupTitle({ gitOpsManagedBy: 's1' })).toBeUndefined();
	});
	it('ignores mismatched syncs even if the server ignores filters', () => {
		const sync = {
			id: 's1',
			projectId: 'p1',
			mode: 'bidirectional',
			name: 'test',
			environmentId: 'e1',
			repositoryId: 'repo',
			branch: 'main',
			composePath: 'compose.yaml',
			targetType: 'project',
			projectName: 'test',
			autoSync: false,
			syncInterval: 5,
			syncDirectory: false,
			maxSyncFiles: 10,
			maxSyncTotalSize: 0,
			maxSyncBinarySize: 0,
			createdAt: '',
			updatedAt: ''
		};
		expect(
			projectGitSync(project, [
				{ ...sync, id: 'other' },
				{ ...sync, projectId: 'other' },
				{ ...sync, mode: 'deploy' }
			])
		).toBeUndefined();
		expect(projectGitSync(project, [sync])).toBe(sync);
		expect(projectGitSync({ ...project, gitOpsSyncMode: 'deploy' }, [sync])).toBeUndefined();
	});
	it('requires both the mode and the operation permission', () => {
		const grants = new Set(['gitops:backup', 'gitops:read', 'gitops:create']);
		const check = (p: string) => grants.has(p);
		expect(projectGitAccess(check, true, 'backup')).toEqual({
			read: true,
			create: true,
			run: false,
			edit: false,
			disconnect: false,
			resolve: true
		});
		expect(projectGitAccess(check, true, 'bidirectional').create).toBe(false);
		grants.add('gitops:bidirectional');
		expect(projectGitAccess(check, true, 'bidirectional').resolve).toBe(false);
		grants.add('gitops:sync');
		expect(projectGitAccess(check, true, 'bidirectional').resolve).toBe(true);
		expect(projectGitAccess(check, false, 'bidirectional').run).toBe(false);
	});
	it('keeps paths relative and prevents new two-way environment files', () => {
		expect(projectGitPaths(' conf\nconf\n.env', 'backup')).toEqual(['conf', '.env']);
		for (const path of ['/etc', '../file', 'sub/../file', '.env', 'foo/.env.local', 'app.ENV'])
			expect(() => projectGitPaths(path, 'bidirectional')).toThrow();
		expect(projectGitPaths('app.env', 'bidirectional', ['app.env'])).toEqual(['app.env']);
	});
});
