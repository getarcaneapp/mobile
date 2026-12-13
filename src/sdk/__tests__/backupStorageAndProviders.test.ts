import { describe, expect, it } from 'vite-plus/test';

import { translateRouteForV3 } from '../client/v3Routes';
import { BackupStorageStats } from '../models/backup/BackupStorageStats';
import { SystemBackupRecoveryKeyCheck } from '../models/backup/SystemBackupRecoveryKeyCheck';
import {
	SecretProviderInput,
	SecretProviderMutationResponse,
	SecretProviderPreset,
	SecretProviderTestResult
} from '../models/variable/SecretProvider';
import { mergeBackupStorageStats } from '../services/SystemBackupsService';

describe('backup storage stats', () => {
	it('routes stats reads through the agent aggregate path', () => {
		expect(
			translateRouteForV3({ method: 'GET', path: 'environments/0,e2/backups/stats', query: [] })
		).toEqual({ method: 'GET', path: 'agents/0,e2/backups/stats', query: [] });
		expect(
			translateRouteForV3({
				method: 'POST',
				path: 'environments/0/backups/stats/refresh',
				query: []
			})
		).toEqual({ method: 'POST', path: 'agents/0/backups/stats/refresh', query: [] });
	});

	it('decodes the envelope with failed environments', () => {
		const stats = BackupStorageStats.decodeEnvelope({
			success: true,
			data: {
				repositories: [
					{
						id: 'r1',
						kind: 'volumes',
						destination: 's3',
						s3DestinationName: 'Offsite',
						snapshotCount: 4,
						storedBytes: 10,
						rawBytes: 20,
						logicalBytes: 40,
						updatedAt: '2026-12-13T10:00:00Z'
					}
				]
			},
			failedEnvironments: [{ environment: { id: 'e2' }, message: 'offline' }]
		});
		expect(stats.repositories[0]).toMatchObject({
			kind: 'volumes',
			snapshotCount: 4,
			rawBytes: 20
		});
		expect(stats.failedEnvironmentCount).toBe(1);
	});

	it('treats missing data as empty', () => {
		expect(BackupStorageStats.decodeEnvelope({ success: true })).toEqual({
			repositories: [],
			failedEnvironmentCount: 0
		});
	});

	it('merges chunks and keeps the newest last backup', () => {
		const older = { createdAt: '2026-12-10T00:00:00Z' } as BackupStorageStats['lastBackup'];
		const newer = { createdAt: '2026-12-12T00:00:00.5Z' } as BackupStorageStats['lastBackup'];
		const merged = mergeBackupStorageStats([
			{ repositories: [], lastBackup: newer, failedEnvironmentCount: 1 },
			{ repositories: [], lastBackup: older, failedEnvironmentCount: 2 }
		]);
		expect(merged.lastBackup).toBe(newer);
		expect(merged.failedEnvironmentCount).toBe(3);
	});
});

describe('recovery key verification', () => {
	it('routes to the v3 verify endpoint', () => {
		expect(
			translateRouteForV3({ method: 'POST', path: 'backups/recovery-key/verify', query: [] })
		).toEqual({ method: 'POST', path: 'backups/recovery/key/verify', query: [] });
	});

	it('decodes repository checks', () => {
		const result = SystemBackupRecoveryKeyCheck.decode({
			repositories: [
				{ kind: 'system', destination: 'local', status: 'valid', snapshots: 3 },
				{ kind: 'volumes', destination: 's3', s3DestinationId: 'd1', status: 'error', error: 'x' }
			]
		});
		expect(result.repositories).toHaveLength(2);
		expect(result.repositories[1]).toMatchObject({ status: 'error', snapshots: 0, error: 'x' });
	});
});

describe('secret providers', () => {
	it('keeps provider routes untouched on v3', () => {
		expect(
			translateRouteForV3({ method: 'PATCH', path: 'variables/providers/p1', query: [] })
		).toEqual({ method: 'PATCH', path: 'variables/providers/p1', query: [] });
		expect(
			translateRouteForV3({ method: 'POST', path: 'variables/providers/p1/refresh', query: [] })
		).toEqual({ method: 'POST', path: 'variables/providers/p1/refresh', query: [] });
	});

	it('encodes inputs with server key names and omits unset fields', () => {
		const body = JSON.parse(
			JSON.stringify(
				SecretProviderInput.encode({ presetID: 'vault', environmentIDs: ['e1'], enabled: false })
			)
		) as Record<string, unknown>;
		expect(body).toEqual({ presetId: 'vault', environmentIds: ['e1'], enabled: false });
	});

	it('decodes presets, test results and mutation responses', () => {
		const preset = SecretProviderPreset.decode({
			source: 'id: doppler',
			definition: {
				id: 'doppler',
				name: 'Doppler',
				kind: 'http',
				inputs: [{ key: 'project', label: 'Project', when: { mode: 'a' }, default: 'x' }],
				credentials: [{ key: 'token', label: 'Token', required: true }]
			}
		});
		expect(preset.definition.inputs[0]).toMatchObject({
			key: 'project',
			defaultValue: 'x',
			when: { mode: 'a' },
			options: []
		});
		expect(preset.definition.credentials[0]?.required).toBe(true);

		const test = SecretProviderTestResult.decode({ success: true, keys: ['A', 'B'] });
		expect(test).toEqual({ success: true, keys: ['A', 'B'], keyCount: 2, skippedKeyCount: 0 });

		const response = SecretProviderMutationResponse.decode({
			syncResults: [{ environmentId: 'e1', status: 'error', error: 'boom' }]
		});
		expect(response.provider).toBeUndefined();
		expect(response.syncResults[0]?.environmentID).toBe('e1');
	});
});
