import { formatFileBytes } from '@/core/networking/remote-data-limits';
import { pluralCount } from '@/core/plural';
import { relativeTimeFormat } from '@/core/relative-time';
import type {
	BackupRepositoryStats,
	BackupStorageStats
} from '@/sdk/models/backup/BackupStorageStats';
import type {
	BackupRepositoryKeyCheck,
	SystemBackupRecoveryKeyCheck
} from '@/sdk/models/backup/SystemBackupRecoveryKeyCheck';
import { parseArcaneDate } from '@/sdk/models/base/date';

import { backupDestinationTitle } from './backup-labels';

export interface BackupStorageTotals {
	storedBytes: number;
	rawBytes: number;
	logicalBytes: number;
	snapshotCount: number;
}

export interface BackupStorageMetrics {
	totalBytes: number;
	storedBytes: number;
	compressionBytes: number;
	deduplicationBytes: number;
	compressionRatio: number;
	deduplicationRatio: number;
}

export interface BackupStorageStat {
	id: string;
	label: string;
	value: string;
	detail: string;
}

export interface BackupStorageSummary {
	isEmpty: boolean;
	headline: string;
	caption: string;
	savedText: string | undefined;
	storedFraction: number;
	stats: BackupStorageStat[];
	updatedText: string | undefined;
	failureText: string | undefined;
}

export function backupStorageTotals(repositories: BackupRepositoryStats[]): BackupStorageTotals {
	return repositories.reduce<BackupStorageTotals>(
		(totals, repository) => ({
			storedBytes: totals.storedBytes + repository.storedBytes,
			rawBytes: totals.rawBytes + repository.rawBytes,
			logicalBytes: totals.logicalBytes + repository.logicalBytes,
			snapshotCount: totals.snapshotCount + repository.snapshotCount
		}),
		{ storedBytes: 0, rawBytes: 0, logicalBytes: 0, snapshotCount: 0 }
	);
}

export function backupStorageMetrics(
	stats: Pick<BackupStorageTotals, 'storedBytes' | 'rawBytes' | 'logicalBytes'>
): BackupStorageMetrics {
	const rawBytes = Math.max(stats.rawBytes, stats.storedBytes);
	const totalBytes = Math.max(stats.logicalBytes, rawBytes);
	return {
		totalBytes,
		storedBytes: stats.storedBytes,
		compressionBytes: rawBytes - stats.storedBytes,
		deduplicationBytes: totalBytes - rawBytes,
		compressionRatio: stats.storedBytes > 0 ? rawBytes / stats.storedBytes : 1,
		deduplicationRatio: rawBytes > 0 ? totalBytes / rawBytes : 1
	};
}

export function relativeAgo(date: Date, now = Date.now()): string {
	const seconds = Math.round((date.getTime() - now) / 1000);
	const format = relativeTimeFormat();
	const abs = Math.abs(seconds);
	if (abs < 60) return format.format(seconds, 'second');
	if (abs < 3600) return format.format(Math.round(seconds / 60), 'minute');
	if (abs < 86400) return format.format(Math.round(seconds / 3600), 'hour');
	if (abs < 86400 * 30) return format.format(Math.round(seconds / 86400), 'day');
	if (abs < 86400 * 365) return format.format(Math.round(seconds / (86400 * 30)), 'month');
	return format.format(Math.round(seconds / (86400 * 365)), 'year');
}

function latestDate(values: (string | undefined)[]): Date | undefined {
	let latest: Date | undefined;
	for (const value of values) {
		const date = parseArcaneDate(value);
		if (date && (!latest || date.getTime() > latest.getTime())) latest = date;
	}
	return latest;
}

const ratioText = (ratio: number) => `${ratio.toFixed(2)}×`;

export function backupStorageSummary(
	stats: BackupStorageStats,
	now = Date.now()
): BackupStorageSummary {
	const { repositories } = stats;
	const totals = backupStorageTotals(repositories);
	const metrics = backupStorageMetrics(totals);
	const updated = latestDate(repositories.map((repository) => repository.updatedAt));
	const lastBackupDate = parseArcaneDate(stats.lastBackup?.createdAt);
	const failureText =
		stats.failedEnvironmentCount > 0
			? `${pluralCount(stats.failedEnvironmentCount, 'agent')} not reporting`
			: undefined;
	const updatedText = updated ? `Updated ${relativeAgo(updated, now)}` : undefined;
	if (repositories.length === 0) {
		return {
			isEmpty: true,
			headline: 'No storage figures yet',
			caption: 'Figures are recorded after the next backup.',
			savedText: undefined,
			storedFraction: 0,
			stats: [],
			updatedText,
			failureText
		};
	}
	const percent =
		metrics.totalBytes > 0 ? Math.round((metrics.storedBytes / metrics.totalBytes) * 100) : 0;
	const lastBackup = stats.lastBackup;
	return {
		isEmpty: false,
		headline: formatFileBytes(metrics.storedBytes),
		caption: `stored of ${formatFileBytes(metrics.totalBytes)} backed up`,
		savedText:
			metrics.totalBytes > metrics.storedBytes
				? `${formatFileBytes(metrics.totalBytes - metrics.storedBytes)} saved`
				: undefined,
		storedFraction: metrics.totalBytes > 0 ? metrics.storedBytes / metrics.totalBytes : 0,
		stats: [
			{
				id: 'stored',
				label: 'Stored',
				value: formatFileBytes(metrics.storedBytes),
				detail: `${percent}% of backed up`
			},
			{
				id: 'compression',
				label: 'Compression',
				value: ratioText(metrics.compressionRatio),
				detail: `${formatFileBytes(metrics.compressionBytes)} saved`
			},
			{
				id: 'deduplication',
				label: 'Deduplication',
				value: ratioText(metrics.deduplicationRatio),
				detail: `${formatFileBytes(metrics.deduplicationBytes)} saved`
			},
			{
				id: 'snapshots',
				label: 'Snapshots',
				value: totals.snapshotCount.toLocaleString(),
				detail: `in ${pluralCount(repositories.length, 'repository', 'repositories')}`
			},
			{
				id: 'last-backup',
				label: 'Last backup',
				value: lastBackupDate ? relativeAgo(lastBackupDate, now) : 'Never',
				detail: lastBackup ? backupDestinationTitle(lastBackup.destination) : ''
			}
		],
		updatedText,
		failureText
	};
}

export type RecoveryKeyVerdict =
	| { kind: 'empty' }
	| { kind: 'rejected'; count: number }
	| { kind: 'opensAll' }
	| { kind: 'partial' };

export interface RecoveryKeyCheckSummary {
	verdict: RecoveryKeyVerdict;
	message: string;
	unreachableMessage: string | undefined;
}

export function recoveryKeyCheckSummary(
	check: SystemBackupRecoveryKeyCheck
): RecoveryKeyCheckSummary {
	const count = (status: string) =>
		check.repositories.filter((repository) => repository.status === status).length;
	const rejected = count('invalid');
	const unreachable = count('error');
	const opened = count('valid');
	const unreachableMessage =
		unreachable === 0
			? undefined
			: unreachable === 1
				? '1 backup repository could not be reached, so the key was not checked against it.'
				: `${unreachable} backup repositories could not be reached, so the key was not checked against them.`;
	if (opened === 0 && rejected === 0 && unreachable === 0) {
		return {
			verdict: { kind: 'empty' },
			message: 'There are no backups yet, so there is nothing to check this key against.',
			unreachableMessage
		};
	}
	if (rejected > 0) {
		return {
			verdict: { kind: 'rejected', count: rejected },
			message:
				rejected === 1
					? 'This key does not open one of your backup repositories. It only opens with the recovery key it currently uses.'
					: `This key does not open ${rejected} of your backup repositories. They only open with the recovery key they currently use.`,
			unreachableMessage
		};
	}
	if (unreachable === 0) {
		return {
			verdict: { kind: 'opensAll' },
			message: 'This key opens every backup repository that has backups.',
			unreachableMessage
		};
	}
	return { verdict: { kind: 'partial' }, message: '', unreachableMessage };
}

export type RecoveryKeyStatusTone = 'success' | 'danger' | 'warning' | 'neutral';

export function repositoryCheckStatus(status: string): {
	title: string;
	tone: RecoveryKeyStatusTone;
} {
	switch (status) {
		case 'valid':
			return { title: 'Opens', tone: 'success' };
		case 'invalid':
			return { title: 'Wrong key', tone: 'danger' };
		case 'error':
			return { title: 'Unreachable', tone: 'warning' };
		default:
			return { title: 'No backups', tone: 'neutral' };
	}
}

export function repositoryCheckTitle(check: BackupRepositoryKeyCheck): string {
	return check.kind === 'volumes' ? 'Volume backups' : 'System backups';
}

export function repositoryCheckDetail(check: BackupRepositoryKeyCheck): string {
	const parts = [
		check.s3DestinationName || check.s3DestinationId || backupDestinationTitle(check.destination)
	];
	if (check.instanceId) parts.push(`Instance ${check.instanceId}`);
	if (check.status === 'valid') parts.push(pluralCount(check.snapshots, 'snapshot'));
	if (check.error) parts.push(check.error);
	return parts.join(' · ');
}

export function repositoryCheckKey(check: BackupRepositoryKeyCheck): string {
	return `${check.kind}:${check.destination}:${check.s3DestinationId ?? ''}:${check.instanceId ?? ''}`;
}
