import { D } from '../base/decoding';
import type { UpdateBackupPolicy } from '../backup/UpdateBackupPolicy';
import { ProjectBackup, ProjectVolume } from './ProjectBackup';

export type GlobalProjectSelectionMode = 'all' | 'allowlist' | 'blocklist' | (string & {});

export interface GlobalProjectVolume {
	environmentId?: string;
	projectId: string;
	key: string;
}

export const GlobalProjectVolume = {
	decode(this: void, raw: unknown): GlobalProjectVolume {
		const o = D.object(raw, 'GlobalProjectVolume');
		return {
			environmentId: D.optString(o, 'environmentId') || undefined,
			projectId: D.optString(o, 'projectId') ?? '',
			key: D.optString(o, 'key') ?? ''
		};
	}
} as const;

export interface GlobalProjectBackupPolicy {
	id: string;
	schedule: string;
	s3DestinationId?: string;
	s3DestinationName?: string;
	selectionMode: GlobalProjectSelectionMode;
	projectIds: string[];
	volumeSelectionMode?: GlobalProjectSelectionMode;
	volumes: GlobalProjectVolume[];
	retentionCount: number;
	enabled: boolean;
	stopContainers: boolean;
	localEnabled: boolean;
	s3Enabled: boolean;
	lastRun?: ProjectBackup;
}

export const GlobalProjectBackupPolicy = {
	decode(this: void, raw: unknown): GlobalProjectBackupPolicy {
		const o = D.object(raw, 'GlobalProjectBackupPolicy');
		return {
			id: D.string(o, 'id'),
			schedule: D.optString(o, 'schedule') ?? '',
			s3DestinationId: D.optString(o, 's3DestinationId'),
			s3DestinationName: D.optString(o, 's3DestinationName'),
			selectionMode: D.optString(o, 'selectionMode') || 'all',
			projectIds: D.optArray(o, 'projectIds', D.str) ?? [],
			volumeSelectionMode: D.optString(o, 'volumeSelectionMode') || undefined,
			volumes: D.optArray(o, 'volumes', GlobalProjectVolume.decode) ?? [],
			retentionCount: D.optInt(o, 'retentionCount') ?? 0,
			enabled: D.optBoolean(o, 'enabled') ?? false,
			stopContainers: D.optBoolean(o, 'stopContainers') ?? false,
			localEnabled: D.optBoolean(o, 'localEnabled') ?? false,
			s3Enabled: D.optBoolean(o, 's3Enabled') ?? false,
			lastRun: D.optNested(o, 'lastRun', ProjectBackup.decode)
		};
	}
} as const;

export interface GlobalProjectBackupPolicyCollection {
	policies: GlobalProjectBackupPolicy[];
}

export const GlobalProjectBackupPolicyCollection = {
	decode(this: void, raw: unknown): GlobalProjectBackupPolicyCollection {
		const o = D.object(raw, 'GlobalProjectBackupPolicyCollection');
		return { policies: D.optArray(o, 'policies', GlobalProjectBackupPolicy.decode) ?? [] };
	}
} as const;

export type UpdateGlobalProjectBackupPolicy = UpdateBackupPolicy & {
	selectionMode: GlobalProjectSelectionMode;
	projectIds: string[];
	volumeSelectionMode?: GlobalProjectSelectionMode;
	volumes?: GlobalProjectVolume[];
};

export interface GlobalProjectBackupOption {
	environmentId?: string;
	environmentName?: string;
	id: string;
	name: string;
	volumes: ProjectVolume[];
	available: boolean;
}

export const GlobalProjectBackupOption = {
	decode(this: void, raw: unknown): GlobalProjectBackupOption {
		const o = D.object(raw, 'GlobalProjectBackupOption');
		const id = D.string(o, 'id');
		return {
			environmentId: D.optString(o, 'environmentId') || undefined,
			environmentName: D.optString(o, 'environmentName') || undefined,
			id,
			name: D.optString(o, 'name') || id,
			volumes: D.optArray(o, 'volumes', ProjectVolume.decode) ?? [],
			available: D.optBoolean(o, 'available') ?? false
		};
	}
} as const;
