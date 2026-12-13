import { describe, expect, it } from 'vite-plus/test';

import type { BackupRepositoryStats } from '@/sdk/models/backup/BackupStorageStats';
import type { BackupRepositoryKeyCheck } from '@/sdk/models/backup/SystemBackupRecoveryKeyCheck';

import {
	backupStorageMetrics,
	backupStorageSummary,
	backupStorageTotals,
	recoveryKeyCheckSummary,
	repositoryCheckDetail,
	repositoryCheckStatus
} from '../backup-storage';

function repository(overrides: Partial<BackupRepositoryStats> = {}): BackupRepositoryStats {
	return {
		id: 'r1',
		kind: 'system',
		destination: 'local',
		snapshotCount: 2,
		storedBytes: 1_000,
		rawBytes: 2_000,
		logicalBytes: 8_000,
		updatedAt: '2026-12-13T10:00:00Z',
		...overrides
	};
}

function check(overrides: Partial<BackupRepositoryKeyCheck> = {}): BackupRepositoryKeyCheck {
	return { kind: 'system', destination: 'local', status: 'valid', snapshots: 3, ...overrides };
}

describe('backup storage metrics', () => {
	it('sums repositories', () => {
		const totals = backupStorageTotals([repository(), repository({ id: 'r2', snapshotCount: 3 })]);
		expect(totals).toEqual({
			storedBytes: 2_000,
			rawBytes: 4_000,
			logicalBytes: 16_000,
			snapshotCount: 5
		});
	});

	it('splits savings into compression and deduplication', () => {
		const metrics = backupStorageMetrics({
			storedBytes: 1_000,
			rawBytes: 2_000,
			logicalBytes: 8_000
		});
		expect(metrics.totalBytes).toBe(8_000);
		expect(metrics.compressionBytes).toBe(1_000);
		expect(metrics.deduplicationBytes).toBe(6_000);
		expect(metrics.compressionRatio).toBe(2);
		expect(metrics.deduplicationRatio).toBe(4);
	});

	it('never reports negative savings when raw is below stored', () => {
		const metrics = backupStorageMetrics({ storedBytes: 5_000, rawBytes: 1_000, logicalBytes: 0 });
		expect(metrics.totalBytes).toBe(5_000);
		expect(metrics.compressionBytes).toBe(0);
		expect(metrics.deduplicationBytes).toBe(0);
		expect(metrics.compressionRatio).toBe(1);
	});

	it('handles empty repositories', () => {
		const metrics = backupStorageMetrics({ storedBytes: 0, rawBytes: 0, logicalBytes: 0 });
		expect(metrics.compressionRatio).toBe(1);
		expect(metrics.deduplicationRatio).toBe(1);
	});
});

describe('backupStorageSummary', () => {
	const now = Date.parse('2026-12-13T10:05:00Z');

	it('describes an empty report', () => {
		const summary = backupStorageSummary({ repositories: [], failedEnvironmentCount: 0 }, now);
		expect(summary.isEmpty).toBe(true);
		expect(summary.stats).toEqual([]);
		expect(summary.failureText).toBeUndefined();
	});

	it('summarizes stored and saved bytes', () => {
		const summary = backupStorageSummary(
			{ repositories: [repository()], failedEnvironmentCount: 2 },
			now
		);
		expect(summary.isEmpty).toBe(false);
		expect(summary.headline).toBe('1 KB');
		expect(summary.caption).toBe('stored of 8 KB backed up');
		expect(summary.savedText).toBe('7 KB saved');
		expect(summary.storedFraction).toBe(0.125);
		expect(summary.failureText).toBe('2 agents not reporting');
		expect(summary.stats.map((stat) => stat.id)).toEqual([
			'stored',
			'compression',
			'deduplication',
			'snapshots',
			'last-backup'
		]);
		expect(summary.stats[0]?.detail).toBe('13% of backed up');
		expect(summary.stats[1]?.value).toBe('2.00×');
		expect(summary.stats[3]?.detail).toBe('in 1 repository');
		expect(summary.stats[4]?.value).toBe('Never');
	});
});

describe('recoveryKeyCheckSummary', () => {
	it('reports when there is nothing to check', () => {
		const summary = recoveryKeyCheckSummary({ repositories: [check({ status: 'missing' })] });
		expect(summary.verdict.kind).toBe('empty');
	});

	it('reports a key that opens every repository', () => {
		const summary = recoveryKeyCheckSummary({
			repositories: [check(), check({ kind: 'volumes' })]
		});
		expect(summary.verdict.kind).toBe('opensAll');
		expect(summary.unreachableMessage).toBeUndefined();
	});

	it('prioritizes rejected repositories and notes unreachable ones', () => {
		const summary = recoveryKeyCheckSummary({
			repositories: [check({ status: 'invalid' }), check({ status: 'error', destination: 's3' })]
		});
		expect(summary.verdict).toEqual({ kind: 'rejected', count: 1 });
		expect(summary.message).toContain('one of your backup repositories');
		expect(summary.unreachableMessage).toBe(
			'1 backup repository could not be reached, so the key was not checked against it.'
		);
	});

	it('stays neutral when only unreachable repositories remain unchecked', () => {
		const summary = recoveryKeyCheckSummary({
			repositories: [check(), check({ status: 'error' }), check({ status: 'error' })]
		});
		expect(summary.verdict.kind).toBe('partial');
		expect(summary.message).toBe('');
		expect(summary.unreachableMessage).toContain('2 backup repositories');
	});
});

describe('repository check rows', () => {
	it('maps statuses', () => {
		expect(repositoryCheckStatus('valid').title).toBe('Opens');
		expect(repositoryCheckStatus('invalid').tone).toBe('danger');
		expect(repositoryCheckStatus('error').title).toBe('Unreachable');
		expect(repositoryCheckStatus('missing').tone).toBe('neutral');
	});

	it('describes the repository location', () => {
		expect(
			repositoryCheckDetail(
				check({ destination: 's3', s3DestinationName: 'Offsite', instanceId: 'abc', snapshots: 1 })
			)
		).toBe('Offsite · Instance abc · 1 snapshot');
		expect(repositoryCheckDetail(check({ status: 'error', error: 'timeout' }))).toBe(
			'Local · timeout'
		);
	});
});
