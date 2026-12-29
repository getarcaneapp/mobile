import { describe, expect, it } from 'vite-plus/test';

import {
	type ProjectBackup,
	ProjectVolume,
	ProjectVolumeKind
} from '@/sdk/models/project/ProjectBackup';

import {
	exportedArchiveFileName,
	isProjectArchiveName,
	mergeRefreshedProjectBackups,
	projectBackupDestinationTitle,
	projectBackupsRefreshCount,
	projectBackupVolumesSummary,
	ProjectBackupPageSize,
	ProjectBackupPolicyDraft,
	projectNameFromArchive,
	projectVolumeNote,
	restorableProjectVolumes,
	restoreAsNewCheckedByDefault,
	restoreAsNewSharesExternalVolumes,
	selectedProjectVolumeKeys
} from '../project-backup-model';
import { projectVolumeSubtitle } from '../project-volume-checklist.types';

function volume(key: string, patch: Partial<ProjectVolume> = {}): ProjectVolume {
	return { key, name: `app_${key}`, kind: 'named', included: true, ...patch };
}

describe('volume selection', () => {
	const volumes = [
		volume('data'),
		volume('cache', { included: false, missing: true }),
		volume('nfs', { kind: 'driverOpts', included: false })
	];

	it('selects included volumes by default and honors overrides', () => {
		expect(selectedProjectVolumeKeys(volumes, {})).toEqual(['data']);
		expect(selectedProjectVolumeKeys(volumes, { data: false })).toEqual([]);
		expect(selectedProjectVolumeKeys(volumes, { cache: true })).toEqual(['data']);
	});

	it('requires explicit selection of bind paths for backups and schedules', () => {
		const bind = ProjectVolume.decode({
			key: '/srv/app',
			name: '/srv/app',
			kind: 'bind',
			included: false
		});
		expect(bind.kind).toBe(ProjectVolumeKind.bind);
		expect(projectVolumeSubtitle(bind, undefined)).toBe('Host bind mount');
		expect(
			selectedProjectVolumeKeys([{ ...bind, backupStore: true }], { [bind.key]: true })
		).toEqual([]);
		expect(projectBackupVolumesSummary({ volumes: [{ ...bind, included: true }] })).toBe(
			`Bind: ${bind.key}`
		);
		const options = [...volumes, bind];
		expect(selectedProjectVolumeKeys(options, {})).toEqual(['data']);
		expect(selectedProjectVolumeKeys(options, { [bind.key]: true })).toEqual(['data', bind.key]);
		const draft = ProjectBackupPolicyDraft.make('id', '0 2 * * *');
		expect(ProjectBackupPolicyDraft.volumeChecked(draft, { ...bind, included: true })).toBe(false);
		const edited = ProjectBackupPolicyDraft.toggleVolume(draft, options, bind.key, true);
		expect(ProjectBackupPolicyDraft.volumeChecked(edited, bind)).toBe(true);
		expect(ProjectBackupPolicyDraft.update(edited).volumes).toEqual(['data', bind.key]);
	});

	it('only restores bind data in place after opt-in and requires sharing for a new project', () => {
		const bind = volume('/srv/app', { kind: 'bind' });
		const captured = [volume('data'), bind];
		const overrides = { [bind.key]: true };
		const inPlace = restorableProjectVolumes(captured);
		expect(selectedProjectVolumeKeys(inPlace, {})).toEqual(['data']);
		expect(selectedProjectVolumeKeys(inPlace, overrides)).toEqual(['data', bind.key]);
		const asNew = restorableProjectVolumes(captured, true);
		expect(asNew).toEqual([volume('data')]);
		expect(selectedProjectVolumeKeys(asNew, overrides)).toEqual(['data']);
		expect(restoreAsNewSharesExternalVolumes(captured, ['data'])).toBe(true);
	});

	it('uses a custom default for restoring as a new project', () => {
		const restorable = [volume('data'), volume('shared', { kind: 'external' })];
		expect(
			selectedProjectVolumeKeys(restorable, {}, () => true, restoreAsNewCheckedByDefault)
		).toEqual(['data']);
	});

	it('explains why a volume is left out', () => {
		expect(projectVolumeNote(volumes[1]!, 'backup')).toContain('Not created yet');
		expect(projectVolumeNote(volumes[2]!, 'export')).toContain('not exported');
		expect(projectVolumeNote(volume('x', { backupStore: true }), 'backup')).toContain(
			"Arcane's backups"
		);
		expect(projectVolumeNote(volume('x', { inUse: true }))).toContain('Mounted');
		expect(projectVolumeNote(volumes[0]!, 'backup')).toBeUndefined();
	});
});

describe('backup rows', () => {
	const backup = (patch: Partial<ProjectBackup> = {}): ProjectBackup => ({
		id: 'b',
		projectId: 'p',
		projectName: 'app',
		composeName: 'app',
		status: 'succeeded',
		trigger: 'manual',
		destination: 'local',
		createdAt: '',
		volumes: [],
		size: 0,
		stoppedContainers: false,
		files: true,
		...patch
	});

	it('summarizes included volumes', () => {
		expect(projectBackupVolumesSummary(backup())).toBe('Files only');
		expect(
			projectBackupVolumesSummary(
				backup({
					volumes: [
						{ key: 'a', name: 'x_a', included: true },
						{ key: 'b', name: 'x_b', included: false }
					]
				})
			)
		).toBe('a');
	});

	it('names the storage', () => {
		expect(projectBackupDestinationTitle(backup())).toBe('Local');
		expect(
			projectBackupDestinationTitle(backup({ destination: 'local_s3', s3DestinationName: 'B2' }))
		).toBe('Local and S3 · B2');
	});

	it('restores only included volumes', () => {
		expect(
			restorableProjectVolumes([
				{ key: 'a', name: 'x_a', included: true, kind: 'external' },
				{ key: 'b', name: 'x_b', included: false }
			])
		).toEqual([{ key: 'a', name: 'x_a', kind: 'external', included: true }]);
	});

	it('requires sharing when an external volume is not restored', () => {
		const volumes = [{ key: 'ext', name: 'ext', included: true, kind: 'external' as const }];
		expect(restoreAsNewSharesExternalVolumes(volumes, [])).toBe(true);
		expect(restoreAsNewSharesExternalVolumes(volumes, ['ext'])).toBe(false);
	});

	it('refreshes pages up to the last running backup', () => {
		expect(projectBackupsRefreshCount([backup(), backup()])).toBe(0);
		expect(projectBackupsRefreshCount([backup({ status: 'running' })])).toBe(ProjectBackupPageSize);
	});

	it('merges a refreshed window with loaded rows', () => {
		const rows = (ids: string[]) => ids.map((id) => ({ id }));
		expect(mergeRefreshedProjectBackups(rows(['a', 'b']), rows(['n', 'a']), 2)).toEqual(
			rows(['n', 'a', 'b'])
		);
		expect(mergeRefreshedProjectBackups(rows(['a', 'b']), rows(['a']), 2)).toEqual(rows(['a']));
	});
});

describe('backup schedules', () => {
	const volumes = [volume('data'), volume('logs'), volume('gone', { included: false })];

	it('follows the project until volumes are chosen', () => {
		const draft = ProjectBackupPolicyDraft.make('id', '0 2 * * *');
		expect(ProjectBackupPolicyDraft.update(draft)).not.toHaveProperty('volumes');
		const edited = ProjectBackupPolicyDraft.toggleVolume(draft, volumes, 'logs', false);
		expect(edited.volumes).toEqual(['data']);
		expect(ProjectBackupPolicyDraft.update(edited).volumes).toEqual(['data']);
		expect(ProjectBackupPolicyDraft.update(draft).id).toBeUndefined();
	});

	it('validates storage choices', () => {
		const draft = ProjectBackupPolicyDraft.make('id', '0 2 * * *');
		expect(ProjectBackupPolicyDraft.isValid(draft)).toBe(true);
		expect(ProjectBackupPolicyDraft.isValid({ ...draft, localEnabled: false })).toBe(false);
		expect(ProjectBackupPolicyDraft.isValid({ ...draft, s3Enabled: true })).toBe(false);
		expect(
			ProjectBackupPolicyDraft.isValid({ ...draft, s3Enabled: true, s3DestinationId: 's3' })
		).toBe(true);
		expect(ProjectBackupPolicyDraft.isValid({ ...draft, schedule: ' ' })).toBe(false);
	});
});

describe('archives', () => {
	it('derives a project name from the archive', () => {
		expect(projectNameFromArchive('My App.arcane.tar.gz')).toBe('my-app');
		expect(projectNameFromArchive('/tmp/nginx.tgz')).toBe('nginx');
	});

	it('accepts gzip tarballs only', () => {
		expect(isProjectArchiveName('app.TAR.GZ')).toBe(true);
		expect(isProjectArchiveName('app.zip')).toBe(false);
	});

	it('keeps the server filename for exports', () => {
		expect(exportedArchiveFileName('app.arcane.tar.gz', 'app')).toBe('app.arcane.tar.gz');
		expect(exportedArchiveFileName('', 'my app')).toBe('my-app.arcane.tar.gz');
	});
});
