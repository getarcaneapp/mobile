import type {
	CreateGitCredential,
	GitCredential,
	GitCredentialAuthType,
	UpdateGitCredential
} from '@/sdk/models/gitOps/GitCredential';

import {
	backendFormField,
	type BackendFormField,
	type JSONObject
} from '../dynamic-resources/dynamic-resource';

export interface GitCredentialForm {
	name: string;
	host: string;
	authType: GitCredentialAuthType;
	username: string;
	token: string;
	sshKey: string;
	sshKeyPassphrase: string;
}

export function gitCredentialForm(credential?: GitCredential): GitCredentialForm {
	return {
		name: credential?.name ?? '',
		host: credential?.host ?? '',
		authType: credential?.authType ?? 'http',
		username: '',
		token: '',
		sshKey: '',
		sshKeyPassphrase: ''
	};
}

const filled = (value: string) => value.trim() !== '';

export function gitCredentialCreateBody(form: GitCredentialForm): CreateGitCredential {
	const body: CreateGitCredential = {
		name: form.name.trim(),
		host: form.host.trim(),
		authType: form.authType
	};
	if (form.authType === 'http') {
		if (filled(form.username)) body.username = form.username.trim();
		body.token = form.token;
	} else {
		body.sshKey = form.sshKey;
		if (form.sshKeyPassphrase !== '') body.sshKeyPassphrase = form.sshKeyPassphrase;
	}
	return body;
}

export function gitCredentialUpdateBody(
	form: GitCredentialForm,
	credential: GitCredential
): UpdateGitCredential {
	const body: UpdateGitCredential = {};
	if (form.name.trim() !== credential.name) body.name = form.name.trim();
	if (credential.authType === 'http') {
		if (filled(form.username)) body.username = form.username.trim();
		if (filled(form.token)) body.token = form.token;
	} else if (filled(form.sshKey)) {
		body.sshKey = form.sshKey;
		body.sshKeyPassphrase = form.sshKeyPassphrase;
	} else if (form.sshKeyPassphrase !== '') {
		body.sshKeyPassphrase = form.sshKeyPassphrase;
	}
	return body;
}

export function gitCredentialFormValid(form: GitCredentialForm, credential?: GitCredential) {
	if (!filled(form.name)) return false;
	if (credential) return Object.keys(gitCredentialUpdateBody(form, credential)).length > 0;
	if (!filled(form.host)) return false;
	return form.authType === 'http' ? filled(form.token) : filled(form.sshKey);
}

export function gitCredentialAuthLabel(authType: GitCredentialAuthType): string {
	return authType === 'ssh' ? 'SSH' : 'HTTPS';
}

export function gitCredentialLabel(credential: GitCredential): string {
	return `${credential.name} · ${credential.host}`;
}

export function gitCredentialSubtitle(credential: GitCredential): string {
	const count = credential.repositoryCount;
	return `${gitCredentialAuthLabel(credential.authType)} · ${count} ${count === 1 ? 'repository' : 'repositories'}`;
}

export function repositoryCredentialBody(
	body: Record<string, unknown>,
	initial?: JSONObject
): Record<string, unknown> {
	const next = { ...body };
	const credentialID = typeof next.credentialId === 'string' ? next.credentialId : '';
	if (credentialID !== '') {
		delete next.authType;
		delete next.username;
		delete next.token;
		delete next.sshKey;
		return next;
	}
	const initialID = initial?.credentialId;
	if (typeof initialID === 'string' && initialID !== '') next.credentialId = '';
	else delete next.credentialId;
	return next;
}

const inlineAuthFields = new Set(['authType', 'username', 'token', 'sshKey']);

export function repositoryFieldsWithCredentials(
	fields: BackendFormField[],
	credentials: GitCredential[]
): BackendFormField[] {
	const field = backendFormField('credentialId', 'Saved Credential', {
		type: {
			kind: 'choice',
			options: ['', ...credentials.map((credential) => credential.id)],
			labels: Object.fromEntries([
				['', 'None'],
				...credentials.map((credential) => [credential.id, gitCredentialLabel(credential)])
			])
		}
	});
	const inline = fields.map((candidate) =>
		inlineAuthFields.has(candidate.id)
			? { ...candidate, visibleWhen: { id: 'credentialId', value: '' } }
			: candidate
	);
	const index = inline.findIndex((candidate) => candidate.id === 'authType');
	return index < 0
		? [...inline, field]
		: [...inline.slice(0, index), field, ...inline.slice(index)];
}
