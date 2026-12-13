import { describe, expect, it } from 'vite-plus/test';

import { translateRouteForV3 } from '../client/v3Routes';
import {
	ProjectBackup,
	ProjectBackupPolicyCollection,
	ProjectExportOptions
} from '../models/project/ProjectBackup';

describe('project backup routes on v3', () => {
	it('asks for exact totals when listing a project backups page', () => {
		const route = translateRouteForV3({
			method: 'GET',
			path: 'environments/0/projects/p1/backups',
			query: [{ name: 'start', value: '0' }]
		});
		expect(route.path).toBe('agents/0/projects/p1/backups');
		expect(route.query).toContainEqual({ name: 'includeTotal', value: 'true' });
	});

	it('keeps backup actions on their own paths', () => {
		expect(
			translateRouteForV3({
				method: 'PUT',
				path: 'environments/e1/projects/p1/backups/policies',
				query: []
			})
		).toEqual({ method: 'PUT', path: 'agents/e1/projects/p1/backups/policies', query: [] });
		expect(
			translateRouteForV3({ method: 'POST', path: 'environments/0/projects/import', query: [] })
		).toEqual({ method: 'POST', path: 'agents/0/projects/import', query: [] });
	});
});

describe('project backup decoding', () => {
	it('fills defaults for omitted fields', () => {
		const backup = ProjectBackup.decode({
			id: 'b1',
			createdAt: '2026-11-25T10:00:00Z',
			status: 'succeeded'
		});
		expect(backup.volumes).toEqual([]);
		expect(backup.files).toBe(false);
		expect(backup.size).toBe(0);
		expect(backup.destination).toBe('local');
	});

	it('decodes volumes and policies', () => {
		const options = ProjectExportOptions.decode({
			running: true,
			volumes: [{ key: 'data', name: 'app_data', kind: 'named', included: true, inUse: true }]
		});
		expect(options.volumes[0]).toMatchObject({ key: 'data', kind: 'named', included: true });

		const collection = ProjectBackupPolicyCollection.decode({
			policies: [
				{
					id: 'p',
					projectId: 'x',
					schedule: '0 0 2 * * *',
					retentionCount: 3,
					enabled: true,
					stopContainers: true,
					localEnabled: true,
					s3Enabled: false
				}
			],
			s3Available: false
		});
		expect(collection.policies[0]?.volumes).toBeUndefined();
	});
});
