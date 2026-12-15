import { describe, expect, it } from 'vite-plus/test';
import {
	ProjectRevision,
	ProjectRevisionDetail
} from '../../../sdk/models/project/ProjectRevision';
import {
	canStageRevision,
	restoreFields,
	revisionDiff,
	supportsHistory
} from '../model/project-revisions';

const project = {
	composeHistoryLimit: 0,
	composeHash: 'original',
	composeFileName: 'compose.yml',
	isArchived: false
};
const raw = {
	id: 'v1',
	createdAt: '2026-01-01T00:00:00Z',
	createdBy: 'Admin',
	source: 'image_update',
	composeFileName: 'compose.yml',
	composeContent: 'services:\n  app: {}',
	overrideFileName: null,
	overrideContent: null,
	restoreSupported: true
};
const revision = ProjectRevisionDetail.decode(raw);

describe('Compose history', () => {
	it('retains paused history and keeps file contents out of metadata', () => {
		expect(supportsHistory(project)).toBe(true);
		expect(supportsHistory({ ...project, composeHistoryLimit: undefined })).toBe(false);
		expect(ProjectRevision.decode(raw)).toEqual({
			id: 'v1',
			createdAt: raw.createdAt,
			createdBy: 'Admin',
			source: 'image_update'
		});
		expect(() => ProjectRevisionDetail.decode({ ...raw, restoreSupported: undefined })).toThrow();
	});
	it('fails closed for incompatible, archived and Git-owned files', () => {
		expect(canStageRevision(project, revision)).toBe(true);
		for (const change of [
			{ composeHash: undefined },
			{ composeFileName: 'other.yaml' },
			{ isArchived: true },
			{ gitOpsManagedBy: 'sync' }
		])
			expect(canStageRevision({ ...project, ...change }, revision)).toBe(false);
		for (const change of [
			{ restoreSupported: false },
			{ multiFile: true },
			{ overrideFileName: 'override.yml' }
		])
			expect(() => restoreFields(project, { ...revision, ...change })).toThrow();
	});
	it('binds explicit saves to the original snapshot and removes only an existing override', () => {
		const fields = { expectedComposeHash: 'original', restoreRevisionId: 'v1' };
		expect(restoreFields(project, revision)).toEqual(fields);
		expect(restoreFields({ ...project, overrideFileName: 'override.yml' }, revision)).toEqual({
			...fields,
			removeOverride: true
		});
		expect(
			restoreFields(project, { ...revision, overrideFileName: 'override.yml', overrideContent: '' })
		).toEqual({ ...fields, overrideContent: '' });
	});
	it('interleaves changed lines, keeps context, and shows override deletion', () => {
		expect(revisionDiff(revision, revision)).toEqual([]);
		expect(
			revisionDiff(
				{
					...revision,
					composeContent: 'services:\n  db: {}',
					overrideFileName: 'override.yml',
					overrideContent: 'name: test'
				},
				revision
			)
		).toEqual([
			{ kind: 'file', text: 'compose.yml' },
			{ kind: 'context', text: '  services:' },
			{ kind: 'removed', text: '-   db: {}' },
			{ kind: 'added', text: '+   app: {}' },
			{ kind: 'file', text: 'override.yml' },
			{ kind: 'removed', text: '- name: test' }
		]);
	});
});
