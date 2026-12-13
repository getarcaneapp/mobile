import { D } from '../base/decoding';
import type { ISODateString } from '../base/date';
import type { BackupHistoryEntry } from './BackupHistoryEntry';

export type BackupRepositoryKind = 'system' | 'volumes' | (string & {});

export interface BackupRepositoryStats {
	id: string;
	kind: BackupRepositoryKind;
	destination: string;
	s3DestinationId?: string;
	s3DestinationName?: string;
	snapshotCount: number;
	storedBytes: number;
	rawBytes: number;
	logicalBytes: number;
	updatedAt?: ISODateString;
}

export interface BackupStorageStats {
	lastBackup?: BackupHistoryEntry;
	repositories: BackupRepositoryStats[];
	failedEnvironmentCount: number;
}

export const BackupRepositoryStats = {
	decode(this: void, raw: unknown): BackupRepositoryStats {
		const o = D.object(raw, 'BackupRepositoryStats');
		return {
			id: D.optString(o, 'id') ?? '',
			kind: D.optString(o, 'kind') ?? 'system',
			destination: D.optString(o, 'destination') ?? 'local',
			s3DestinationId: D.optString(o, 's3DestinationId') || undefined,
			s3DestinationName: D.optString(o, 's3DestinationName') || undefined,
			snapshotCount: D.optStringOrNumber(o, 'snapshotCount') ?? 0,
			storedBytes: D.optStringOrNumber(o, 'storedBytes') ?? 0,
			rawBytes: D.optStringOrNumber(o, 'rawBytes') ?? 0,
			logicalBytes: D.optStringOrNumber(o, 'logicalBytes') ?? 0,
			updatedAt: D.optString(o, 'updatedAt')
		};
	}
} as const;

export const BackupStorageStats = {
	empty(this: void): BackupStorageStats {
		return { repositories: [], failedEnvironmentCount: 0 };
	},

	decode(this: void, raw: unknown): BackupStorageStats {
		if (raw === undefined || raw === null) return BackupStorageStats.empty();
		const o = D.object(raw, 'BackupStorageStats');
		return {
			lastBackup: D.optNested(o, 'lastBackup', D.cast<BackupHistoryEntry>),
			repositories: D.optArray(o, 'repositories', BackupRepositoryStats.decode) ?? [],
			failedEnvironmentCount: 0
		};
	},

	decodeEnvelope(this: void, raw: unknown): BackupStorageStats {
		const o = D.object(raw, 'BackupStorageStatsResponse');
		const stats = BackupStorageStats.decode(o.data);
		const failed = Array.isArray(o.failedEnvironments) ? o.failedEnvironments.length : 0;
		return { ...stats, failedEnvironmentCount: failed };
	}
} as const;
