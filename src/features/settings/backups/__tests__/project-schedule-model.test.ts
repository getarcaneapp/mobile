import { describe, expect, it } from 'vite-plus/test';

import type {
	GlobalProjectBackupOption,
	GlobalProjectBackupPolicy
} from '@/sdk/models/project/GlobalProjectBackup';

import {
	canonicalProjectKey,
	filterProjectOptions,
	projectChecked,
	projectIncluded,
	projectOptionKey,
	ProjectScheduleDraft,
	projectSelectionSummary,
	projectTargetSubtitle,
	projectVolumeGroups,
	supportsVolumeSelection,
	toggleProject,
	toggleVolume,
	volumeChecked,
	volumeSelectionSummary,
	volumeTargetSubtitle
} from '../project-schedule-model';

function option(overrides: Partial<GlobalProjectBackupOption> = {}): GlobalProjectBackupOption {
	return { id: 'p1', name: 'web', volumes: [], available: true, ...overrides };
}

function policy(overrides: Partial<GlobalProjectBackupPolicy> = {}): GlobalProjectBackupPolicy {
	return {
		id: 'g1',
		schedule: '0 0 2 * * *',
		selectionMode: 'allowlist',
		projectIds: ['p1'],
		volumes: [],
		retentionCount: 7,
		enabled: true,
		stopContainers: true,
		localEnabled: true,
		s3Enabled: false,
		...overrides
	};
}

const volume = (key: string, extra = {}) => ({
	key,
	name: `web_${key}`,
	kind: 'named' as const,
	included: true,
	...extra
});

describe('project schedule drafts', () => {
	it('round-trips a saved policy into an update', () => {
		const draft = ProjectScheduleDraft.fromPolicy(
			policy({ volumeSelectionMode: 'allowlist', volumes: [{ projectId: 'p1', key: 'data' }] })
		);
		expect(ProjectScheduleDraft.update(draft, true)).toEqual({
			id: 'g1',
			enabled: true,
			schedule: '0 0 2 * * *',
			retentionCount: 7,
			stopContainers: true,
			localEnabled: true,
			s3Enabled: false,
			s3DestinationId: undefined,
			selectionMode: 'allowlist',
			projectIds: ['p1'],
			volumeSelectionMode: 'allowlist',
			volumes: [{ projectId: 'p1', key: 'data' }]
		});
	});

	it('omits volume fields for servers without volume selection', () => {
		const update = ProjectScheduleDraft.update(
			ProjectScheduleDraft.make('new', '0 2 * * *'),
			false
		);
		expect(update.id).toBeUndefined();
		expect(update).not.toHaveProperty('volumeSelectionMode');
		expect(update).not.toHaveProperty('volumes');
	});

	it('clears lists when selecting everything', () => {
		const draft = {
			...ProjectScheduleDraft.fromPolicy(policy({ volumes: [{ projectId: 'p1', key: 'a' }] })),
			selectionMode: 'all' as const
		};
		const update = ProjectScheduleDraft.update(draft, true);
		expect(update.projectIds).toEqual([]);
		expect(update.volumes).toEqual([]);
	});

	it('requires storage and a destination for S3', () => {
		const draft = ProjectScheduleDraft.make('n', '0 2 * * *');
		expect(ProjectScheduleDraft.isValid(draft)).toBe(true);
		expect(ProjectScheduleDraft.isValid({ ...draft, localEnabled: false })).toBe(false);
		expect(ProjectScheduleDraft.isValid({ ...draft, s3Enabled: true })).toBe(false);
		expect(ProjectScheduleDraft.isValid({ ...draft, schedule: ' ' })).toBe(false);
	});

	it('runs only saved, enabled policies', () => {
		expect(ProjectScheduleDraft.canRun(ProjectScheduleDraft.make('n', '0 2 * * *'))).toBe(false);
		const saved = ProjectScheduleDraft.fromPolicy(policy());
		expect(ProjectScheduleDraft.canRun({ ...saved, enabled: false })).toBe(true);
		expect(
			ProjectScheduleDraft.canRun(ProjectScheduleDraft.fromPolicy(policy({ enabled: false })))
		).toBe(false);
	});
});

describe('project selection', () => {
	it('matches legacy ids to local environment options', () => {
		expect(canonicalProjectKey('p1')).toBe('0:p1');
		expect(projectOptionKey(option({ environmentId: 'e2' }))).toBe('e2:p1');
		expect(projectChecked({ projectIds: ['p1'] }, option({ environmentId: '0' }))).toBe(true);
		expect(projectChecked({ projectIds: ['p1'] }, option({ environmentId: 'e2' }))).toBe(false);
		expect(projectChecked({ projectIds: ['0:p1'] }, option())).toBe(true);
	});

	it('toggles without duplicating legacy entries', () => {
		const draft = { ...ProjectScheduleDraft.make('n', '0 2 * * *'), projectIds: ['p1', 'p2'] };
		const local = option({ environmentId: '0' });
		const cleared = toggleProject(draft, local, false);
		expect(cleared.projectIds).toEqual(['p2']);
		expect(toggleProject(cleared, local, true).projectIds).toEqual(['0:p1', 'p2']);
	});

	it('applies allowlist and blocklist modes', () => {
		const listed = { projectIds: ['p1'] };
		expect(projectIncluded({ ...listed, selectionMode: 'all' }, option({ id: 'x' }))).toBe(true);
		expect(projectIncluded({ ...listed, selectionMode: 'allowlist' }, option())).toBe(true);
		expect(projectIncluded({ ...listed, selectionMode: 'blocklist' }, option())).toBe(false);
	});

	it('filters by name and environment', () => {
		const options = [option(), option({ id: 'p2', name: 'db', environmentName: 'Prod' })];
		expect(filterProjectOptions(options, ' prod ').map((o) => o.id)).toEqual(['p2']);
		expect(filterProjectOptions(options, '')).toHaveLength(2);
	});

	it('summarizes the selection', () => {
		expect(projectSelectionSummary({ selectionMode: 'all', projectIds: ['p1'] })).toBe(
			'All projects'
		);
		expect(projectSelectionSummary({ selectionMode: 'allowlist', projectIds: [] })).toBe('None');
		expect(projectSelectionSummary({ selectionMode: 'allowlist', projectIds: ['a', 'b'] })).toBe(
			'2 projects'
		);
		expect(projectSelectionSummary({ selectionMode: 'blocklist', projectIds: ['a'] })).toBe(
			'All except 1 project'
		);
	});

	it('describes project options', () => {
		expect(projectTargetSubtitle({ environmentName: 'Prod', available: false })).toBe(
			'Prod · Unavailable'
		);
		expect(projectTargetSubtitle({ available: true })).toBe('');
	});
});

describe('volume selection', () => {
	it('toggles volumes per project and environment', () => {
		const remote = option({ environmentId: 'e2' });
		const draft = toggleVolume(ProjectScheduleDraft.make('n', '0 2 * * *'), remote, 'data', true);
		expect(draft.volumes).toEqual([{ environmentId: 'e2', projectId: 'p1', key: 'data' }]);
		expect(volumeChecked(draft, remote, 'data')).toBe(true);
		expect(volumeChecked(draft, option(), 'data')).toBe(false);
		expect(toggleVolume(draft, remote, 'data', false).volumes).toEqual([]);
	});

	it('treats an omitted environment as the local one', () => {
		const draft = { volumes: [{ projectId: 'p1', key: 'data' }] };
		expect(volumeChecked(draft, option({ environmentId: '0' }), 'data')).toBe(true);
	});

	it('groups volumes of included projects and keeps saved ones that are gone', () => {
		const options = [
			option({ volumes: [volume('data'), volume('cache', { missing: true })] }),
			option({ id: 'p2', name: 'db', volumes: [volume('pg')] })
		];
		const groups = projectVolumeGroups(
			{
				selectionMode: 'allowlist',
				projectIds: ['p1'],
				volumes: [{ projectId: 'p1', key: 'old' }]
			},
			options
		);
		expect(groups).toHaveLength(1);
		expect(groups[0]?.title).toBe('web');
		expect(groups[0]?.items.map((item) => [item.key, item.missing, item.available])).toEqual([
			['data', false, true],
			['cache', true, true],
			['old', false, false]
		]);
		expect(groups[0]?.items[0]?.detail).toBe('web_data');
	});

	it('searches volume keys and project titles', () => {
		const options = [
			option({ volumes: [volume('data'), volume('cache')] }),
			option({ id: 'p2', name: 'db', environmentName: 'Prod', volumes: [volume('pg')] })
		];
		const draft = { selectionMode: 'all' as const, projectIds: [], volumes: [] };
		expect(projectVolumeGroups(draft, options, 'cache').map((g) => g.items.length)).toEqual([1]);
		expect(projectVolumeGroups(draft, options, 'prod')[0]?.title).toBe('Prod · db');
	});

	it('summarizes and describes volumes', () => {
		expect(volumeSelectionSummary({ volumeSelectionMode: 'allowlist', volumes: [] })).toBe(
			'Files only'
		);
		expect(
			volumeSelectionSummary({
				volumeSelectionMode: 'blocklist',
				volumes: [{ projectId: 'p', key: 'a' }]
			})
		).toBe('All except 1 volume');
		expect(volumeTargetSubtitle({ detail: 'x', missing: true, available: true })).toBe(
			'x · Not created yet'
		);
	});

	it('detects volume selection support', () => {
		expect(supportsVolumeSelection([{}], [option()])).toBe(false);
		expect(supportsVolumeSelection([{ volumeSelectionMode: 'all' }], [])).toBe(true);
		expect(supportsVolumeSelection([], [option({ volumes: [volume('a')] })])).toBe(true);
	});
});
