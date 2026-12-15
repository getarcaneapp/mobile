import type { ISODateString } from '../base/date';

export type GitCredentialAuthType = 'http' | 'ssh';

export interface GitCredential {
	id: string;
	name: string;
	host: string;
	authType: GitCredentialAuthType;
	repositoryCount: number;
	updatedAt: ISODateString;
}

export interface CreateGitCredential {
	name: string;
	host: string;
	authType: GitCredentialAuthType;
	username?: string;
	token?: string;
	sshKey?: string;
	sshKeyPassphrase?: string;
}

export interface UpdateGitCredential {
	name?: string;
	username?: string;
	token?: string;
	sshKey?: string;
	sshKeyPassphrase?: string;
}
