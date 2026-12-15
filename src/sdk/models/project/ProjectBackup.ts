import type { ISODateString } from '../base/date';
import { D, decodeEnumString } from '../base/decoding';
import type { UpdateBackupPolicy } from '../backup/UpdateBackupPolicy';

export type ProjectVolumeKind = 'named' | 'external' | 'driverOpts' | 'bind' | (string & {});

export const ProjectVolumeKind = {
	named: 'named',
	bind: 'bind',
	external: 'external',
	driverOpts: 'driverOpts'
} as const;

export interface ProjectVolume {
	key: string;
	name: string;
	kind: ProjectVolumeKind;
	driver?: string;
	included: boolean;
	missing?: boolean;
	inUse?: boolean;
	backupStore?: boolean;
}

export const ProjectVolume = {
	decode(this: void, raw: unknown): ProjectVolume {
		const o = D.object(raw, 'ProjectVolume');
		return {
			key: D.string(o, 'key'),
			name: D.optString(o, 'name') ?? '',
			kind: decodeEnumString(o.kind, 'named'),
			driver: D.optString(o, 'driver'),
			included: D.optBoolean(o, 'included') ?? false,
			missing: D.optBoolean(o, 'missing'),
			inUse: D.optBoolean(o, 'inUse'),
			backupStore: D.optBoolean(o, 'backupStore')
		};
	}
} as const;

export interface ProjectExportOptions {
	volumes: ProjectVolume[];
	running: boolean;
}

export const ProjectExportOptions = {
	decode(this: void, raw: unknown): ProjectExportOptions {
		const o = D.object(raw, 'ProjectExportOptions');
		return {
			volumes: D.optArray(o, 'volumes', ProjectVolume.decode) ?? [],
			running: D.optBoolean(o, 'running') ?? false
		};
	}
} as const;

export interface ExportProjectArchive {
	volumes?: string[];
	stopProject?: boolean;
}

export interface ImportProjectArchive {
	uploadId: string;
	name: string;
	projectId?: string;
	tags?: string[];
	start?: boolean;
}

export type ProjectBackupDestination = 'local' | 's3' | 'local_s3' | (string & {});

export interface CreateProjectBackupRequest {
	stopContainers?: boolean;
	destination?: ProjectBackupDestination;
	s3DestinationId?: string;
	volumes?: string[];
}

export interface ProjectBackupVolume {
	key: string;
	name: string;
	kind?: ProjectVolumeKind;
	included: boolean;
}

export const ProjectBackupVolume = {
	decode(this: void, raw: unknown): ProjectBackupVolume {
		const o = D.object(raw, 'ProjectBackupVolume');
		return {
			key: D.string(o, 'key'),
			name: D.optString(o, 'name') ?? '',
			kind: D.optString(o, 'kind'),
			included: D.optBoolean(o, 'included') ?? false
		};
	}
} as const;

export type ProjectBackupStatus = 'running' | 'succeeded' | 'failed' | (string & {});

export interface ProjectBackup {
	id: string;
	projectId: string;
	projectName: string;
	composeName: string;
	status: ProjectBackupStatus;
	trigger: string;
	destination: ProjectBackupDestination;
	createdAt: ISODateString;
	completedAt?: ISODateString;
	activityId?: string;
	remoteAvailable?: boolean;
	s3DestinationId?: string;
	s3DestinationName?: string;
	policyId?: string;
	error?: string;
	volumes: ProjectBackupVolume[];
	size: number;
	stoppedContainers: boolean;
	files: boolean;
}

export const ProjectBackup = {
	decode(this: void, raw: unknown): ProjectBackup {
		const o = D.object(raw, 'ProjectBackup');
		return {
			id: D.string(o, 'id'),
			projectId: D.optString(o, 'projectId') ?? '',
			projectName: D.optString(o, 'projectName') ?? '',
			composeName: D.optString(o, 'composeName') ?? '',
			status: D.optString(o, 'status') ?? '',
			trigger: D.optString(o, 'trigger') ?? '',
			destination: D.optString(o, 'destination') ?? 'local',
			createdAt: D.string(o, 'createdAt'),
			completedAt: D.optString(o, 'completedAt'),
			activityId: D.optString(o, 'activityId'),
			remoteAvailable: D.optBoolean(o, 'remoteAvailable'),
			s3DestinationId: D.optString(o, 's3DestinationId'),
			s3DestinationName: D.optString(o, 's3DestinationName'),
			policyId: D.optString(o, 'policyId'),
			error: D.optString(o, 'error'),
			volumes: D.optArray(o, 'volumes', ProjectBackupVolume.decode) ?? [],
			size: D.optNumber(o, 'size') ?? 0,
			stoppedContainers: D.optBoolean(o, 'stoppedContainers') ?? false,
			files: D.optBoolean(o, 'files') ?? false
		};
	}
} as const;

export interface ProjectBackupPolicy {
	id: string;
	projectId: string;
	schedule: string;
	s3DestinationId?: string;
	s3DestinationName?: string;
	volumes?: string[];
	retentionCount: number;
	enabled: boolean;
	stopContainers: boolean;
	localEnabled: boolean;
	s3Enabled: boolean;
	lastRun?: ProjectBackup;
}

export const ProjectBackupPolicy = {
	decode(this: void, raw: unknown): ProjectBackupPolicy {
		const o = D.object(raw, 'ProjectBackupPolicy');
		return {
			id: D.string(o, 'id'),
			projectId: D.optString(o, 'projectId') ?? '',
			schedule: D.optString(o, 'schedule') ?? '',
			s3DestinationId: D.optString(o, 's3DestinationId'),
			s3DestinationName: D.optString(o, 's3DestinationName'),
			volumes: D.optArray(o, 'volumes', D.str),
			retentionCount: D.optInt(o, 'retentionCount') ?? 0,
			enabled: D.optBoolean(o, 'enabled') ?? false,
			stopContainers: D.optBoolean(o, 'stopContainers') ?? false,
			localEnabled: D.optBoolean(o, 'localEnabled') ?? false,
			s3Enabled: D.optBoolean(o, 's3Enabled') ?? false,
			lastRun: D.optNested(o, 'lastRun', ProjectBackup.decode)
		};
	}
} as const;

export interface ProjectBackupPolicyCollection {
	policies: ProjectBackupPolicy[];
	s3Available: boolean;
}

export const ProjectBackupPolicyCollection = {
	decode(this: void, raw: unknown): ProjectBackupPolicyCollection {
		const o = D.object(raw, 'ProjectBackupPolicyCollection');
		return {
			policies: D.optArray(o, 'policies', ProjectBackupPolicy.decode) ?? [],
			s3Available: D.optBoolean(o, 's3Available') ?? false
		};
	}
} as const;

export type UpdateProjectBackupPolicy = UpdateBackupPolicy & { volumes?: string[] };

export interface RestoreProjectBackupRequest {
	files?: boolean;
	redeploy?: boolean;
	volumes?: string[];
}

export interface RestoreProjectBackupAsNewRequest {
	name: string;
	volumes?: string[];
	start?: boolean;
	shareExternalVolumes?: boolean;
}

export interface DiscoverProjectBackupsRequest {
	destination?: 'local' | 's3';
	s3DestinationId?: string;
}
