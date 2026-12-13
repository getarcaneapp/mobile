import { D } from '../base/decoding';

export type RecoveryKeyCheckStatus = 'valid' | 'invalid' | 'missing' | 'error' | (string & {});

export interface BackupRepositoryKeyCheck {
	kind: string;
	destination: string;
	s3DestinationId?: string;
	s3DestinationName?: string;
	instanceId?: string;
	status: RecoveryKeyCheckStatus;
	error?: string;
	snapshots: number;
}

export interface SystemBackupRecoveryKeyCheck {
	repositories: BackupRepositoryKeyCheck[];
}

export const BackupRepositoryKeyCheck = {
	decode(this: void, raw: unknown): BackupRepositoryKeyCheck {
		const o = D.object(raw, 'BackupRepositoryKeyCheck');
		return {
			kind: D.optString(o, 'kind') ?? 'system',
			destination: D.optString(o, 'destination') ?? 'local',
			s3DestinationId: D.optString(o, 's3DestinationId') || undefined,
			s3DestinationName: D.optString(o, 's3DestinationName') || undefined,
			instanceId: D.optString(o, 'instanceId') || undefined,
			status: D.optString(o, 'status') ?? 'error',
			error: D.optString(o, 'error') || undefined,
			snapshots: D.optStringOrNumber(o, 'snapshots') ?? 0
		};
	}
} as const;

export const SystemBackupRecoveryKeyCheck = {
	decode(this: void, raw: unknown): SystemBackupRecoveryKeyCheck {
		if (raw === undefined || raw === null) return { repositories: [] };
		const o = D.object(raw, 'SystemBackupRecoveryKeyCheck');
		return {
			repositories: D.optArray(o, 'repositories', BackupRepositoryKeyCheck.decode) ?? []
		};
	}
} as const;
