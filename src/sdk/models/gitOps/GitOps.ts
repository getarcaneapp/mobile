import type { ISODateString } from '../base/date';

export interface GitRepository {
	credentialId?: string;
	id: string;
	name: string;
	url: string;
	authType: string;
	username?: string;
	sshHostKeyVerification?: string;
	description?: string;
	provider?: string;
	enabled: boolean;
	createdAt: ISODateString;
	updatedAt: ISODateString;
}

export interface CreateGitRepository {
	credentialId?: string;
	name: string;
	url: string;
	authType?: string;
	username?: string;
	token?: string;
	sshKey?: string;
	sshHostKeyVerification?: string;
	description?: string;
	enabled?: boolean;
}

export interface UpdateGitRepository {
	credentialId?: string;
	name?: string;
	url?: string;
	authType?: string;
	username?: string;
	token?: string;
	sshKey?: string;
	sshHostKeyVerification?: string;
	description?: string;
	enabled?: boolean;
}

export type GitOpsDriftStatus =
	| 'unknown'
	| 'in_sync'
	| 'configuration'
	| 'runtime'
	| 'both'
	| (string & {});

export interface GitOpsDrift {
	status: GitOpsDriftStatus;
	configuration: string[];
	runtime: string[];
	checkedAt: ISODateString;
}

export interface GitOpsSync {
	drift?: GitOpsDrift;
	id: string;
	name: string;
	environmentId: string;
	repositoryId: string;
	repository?: GitRepository;
	branch: string;
	composePath: string;
	composeOverridePath?: string;
	envContent?: string;
	targetType: string;
	projectName: string;
	projectId?: string;
	autoSync: boolean;
	syncInterval: number;
	syncDirectory: boolean;
	syncedFiles?: string;
	maxSyncFiles: number;
	maxSyncTotalSize: number;
	maxSyncBinarySize: number;
	lastSyncAt?: ISODateString;
	lastSyncStatus?: string;
	lastSyncError?: string;
	lastSyncCommit?: string;
	mode?: string;
	backupDirectory?: string;
	backupPaths?: string[];
	backupState?: string;
	backupFailureReason?: string;
	lastBackupAt?: ISODateString;
	pullImageAfterSync?: boolean;
	redeployAfterSync?: boolean;
	redeployPolicy?: GitOpsRedeployPolicy;
	backupOnSave?: boolean;
	backupPending?: boolean;
	createdAt: ISODateString;
	updatedAt: ISODateString;
}

export type GitOpsRedeployPolicy = 'running' | 'always' | 'never' | (string & {});

export const GitOpsRedeployPolicy = {
	running: 'running',
	always: 'always',
	never: 'never'
} as const satisfies Record<string, GitOpsRedeployPolicy>;

export const GitOpsSync = {
	isBackup(sync: GitOpsSync): boolean {
		return sync.mode === 'backup';
	},

	supportsChangedFilesOnly(sync: { mode?: string; drift?: GitOpsDrift }): boolean {
		return sync.drift !== undefined && (sync.mode ?? 'deploy') === 'deploy';
	}
} as const;

export interface GitOpsSyncCounts {
	totalSyncs: number;
	activeSyncs: number;
	successfulSyncs: number;
	deploySyncs?: number;
	backupSyncs?: number;
	bidirectionalSyncs?: number;
}

export interface CreateGitOpsSync {
	name: string;
	repositoryId: string;
	branch: string;
	composePath?: string;
	composeOverridePath?: string;
	envContent?: string;
	targetType?: string;
	projectName?: string;
	projectId?: string;
	mode?: string;
	backupDirectory?: string;
	backupPaths?: string[];
	backupOnSave?: boolean;
	pullImageAfterSync?: boolean;
	redeployAfterSync?: boolean;
	redeployPolicy?: GitOpsRedeployPolicy;
	autoSync?: boolean;
	syncInterval?: number;
	syncDirectory?: boolean;
	maxSyncFiles?: number;
	maxSyncTotalSize?: number;
	maxSyncBinarySize?: number;
}

export interface UpdateGitOpsSync {
	name?: string;
	repositoryId?: string;
	branch?: string;
	composePath?: string;
	composeOverridePath?: string;
	envContent?: string;
	targetType?: string;
	projectName?: string;
	projectId?: string;
	mode?: string;
	backupDirectory?: string;
	backupPaths?: string[];
	backupOnSave?: boolean;
	pullImageAfterSync?: boolean;
	redeployAfterSync?: boolean;
	redeployPolicy?: GitOpsRedeployPolicy;
	autoSync?: boolean;
	syncInterval?: number;
	syncDirectory?: boolean;
	maxSyncFiles?: number;
	maxSyncTotalSize?: number;
	maxSyncBinarySize?: number;
}

export interface GitOpsSyncResult {
	skipped?: boolean;
	success: boolean;
	message: string;
	error?: string;
	syncedAt: ISODateString;
}

export type GitOpsFileTreeNodeType = 'file' | 'directory';

export const GitOpsFileTreeNodeType = {
	file: 'file',
	directory: 'directory'
} as const satisfies Record<string, GitOpsFileTreeNodeType>;

export interface GitOpsFileTreeNode {
	name: string;
	path: string;
	type: GitOpsFileTreeNodeType;
	size?: number;
	children?: GitOpsFileTreeNode[];
}

export interface GitOpsBrowseResponse {
	path: string;
	files: GitOpsFileTreeNode[];
}

export interface GitOpsBranchInfo {
	name: string;
	isDefault: boolean;
}

export interface GitOpsBranchesResponse {
	branches: GitOpsBranchInfo[];
}

export interface GitOpsSyncStatus {
	mode?: string;
	drift?: GitOpsDrift;
	id: string;
	autoSync: boolean;
	nextSyncAt?: ISODateString;
	lastSyncAt?: ISODateString;
	lastSyncStatus?: string;
	lastSyncError?: string;
	lastSyncCommit?: string;
}
