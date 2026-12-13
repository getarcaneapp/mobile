import { describe, expect, it } from 'vite-plus/test';

import { translateRouteForV3 } from '../client/v3Routes';
import {
	GlobalProjectBackupOption,
	GlobalProjectBackupPolicyCollection
} from '../models/project/GlobalProjectBackup';

describe('global project backup routes on v3', () => {
	it('keeps the server-wide paths', () => {
		for (const [method, path] of [
			['GET', 'backups/projects/config'],
			['PUT', 'backups/projects/config'],
			['GET', 'backups/projects/options'],
			['POST', 'backups/projects/run']
		] as const) {
			expect(translateRouteForV3({ method, path, query: [] })).toEqual({
				method,
				path,
				query: []
			});
		}
	});
});

describe('global project backup decoding', () => {
	it('decodes policies with volume selection', () => {
		const collection = GlobalProjectBackupPolicyCollection.decode({
			policies: [
				{
					id: 'g1',
					schedule: '0 2 * * *',
					selectionMode: 'blocklist',
					projectIds: ['0:p1'],
					volumeSelectionMode: 'allowlist',
					volumes: [{ environmentId: '', projectId: 'p1', key: 'data' }],
					retentionCount: 3,
					enabled: true,
					stopContainers: true,
					localEnabled: true,
					s3Enabled: false,
					lastRun: { id: 'b1', createdAt: '2026-11-25T10:00:00Z', status: 'succeeded' }
				}
			]
		});
		const policy = collection.policies[0];
		expect(policy?.selectionMode).toBe('blocklist');
		expect(policy?.volumeSelectionMode).toBe('allowlist');
		expect(policy?.volumes).toEqual([{ environmentId: undefined, projectId: 'p1', key: 'data' }]);
		expect(policy?.lastRun?.id).toBe('b1');
	});

	it('tolerates servers without volume selection', () => {
		const collection = GlobalProjectBackupPolicyCollection.decode({
			policies: [{ id: 'g1', schedule: '0 2 * * *', selectionMode: 'all' }]
		});
		expect(collection.policies[0]?.volumeSelectionMode).toBeUndefined();
		expect(collection.policies[0]?.projectIds).toEqual([]);
		expect(collection.policies[0]?.volumes).toEqual([]);
		expect(GlobalProjectBackupPolicyCollection.decode({}).policies).toEqual([]);
	});

	it('decodes project options', () => {
		const tagged = GlobalProjectBackupOption.decode({
			environmentId: 'e2',
			environmentName: 'Prod',
			id: 'p1',
			name: 'web',
			available: true,
			volumes: [{ key: 'data', name: 'web_data', kind: 'named', included: true }]
		});
		expect(tagged).toMatchObject({ environmentId: 'e2', environmentName: 'Prod', name: 'web' });
		expect(tagged.volumes[0]?.key).toBe('data');

		const legacy = GlobalProjectBackupOption.decode({ id: 'p2' });
		expect(legacy).toEqual({
			environmentId: undefined,
			environmentName: undefined,
			id: 'p2',
			name: 'p2',
			volumes: [],
			available: false
		});
	});
});
