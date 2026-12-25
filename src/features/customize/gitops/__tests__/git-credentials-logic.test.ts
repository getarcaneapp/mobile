import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import type { GitCredential } from '@/sdk/models/gitOps/GitCredential';

import { backendFormField, choiceLabel } from '../../dynamic-resources/dynamic-resource';
import {
	gitCredentialCreateBody,
	gitCredentialForm,
	gitCredentialFormValid,
	gitCredentialUpdateBody,
	repositoryCredentialBody,
	repositoryFieldsWithCredentials
} from '../git-credentials-logic';

const https: GitCredential = {
	id: 'c1',
	name: 'GitHub',
	host: 'github.com',
	authType: 'http',
	repositoryCount: 2,
	updatedAt: '2026-01-01T00:00:00Z'
};
const ssh: GitCredential = { ...https, id: 'c2', name: 'Deploy', authType: 'ssh' };

describe('Git credential form', () => {
	it('starts edits with blank secrets', () => {
		const form = gitCredentialForm(https);
		assert.equal(form.name, 'GitHub');
		assert.equal(form.token, '');
		assert.equal(form.username, '');
		assert.equal(form.sshKey, '');
	});

	it('requires a secret on create', () => {
		const form = { ...gitCredentialForm(), name: 'GitHub', host: 'github.com' };
		assert.equal(gitCredentialFormValid(form), false);
		assert.equal(gitCredentialFormValid({ ...form, token: 'abc' }), true);
		assert.equal(gitCredentialFormValid({ ...form, authType: 'ssh', token: 'abc' }), false);
	});

	it('sends only the fields for the chosen method on create', () => {
		const body = gitCredentialCreateBody({
			...gitCredentialForm(),
			name: ' GitHub ',
			host: 'github.com',
			authType: 'ssh',
			token: 'leftover',
			sshKey: 'KEY'
		});
		assert.deepEqual(body, { name: 'GitHub', host: 'github.com', authType: 'ssh', sshKey: 'KEY' });
	});

	it('omits untouched secrets on edit', () => {
		assert.deepEqual(gitCredentialUpdateBody(gitCredentialForm(https), https), {});
		assert.equal(gitCredentialFormValid(gitCredentialForm(https), https), false);
		assert.deepEqual(
			gitCredentialUpdateBody({ ...gitCredentialForm(https), name: 'Renamed' }, https),
			{ name: 'Renamed' }
		);
		assert.deepEqual(gitCredentialUpdateBody({ ...gitCredentialForm(https), token: 't' }, https), {
			token: 't'
		});
	});

	it('resets the passphrase with a new SSH key', () => {
		assert.deepEqual(gitCredentialUpdateBody({ ...gitCredentialForm(ssh), sshKey: 'KEY' }, ssh), {
			sshKey: 'KEY',
			sshKeyPassphrase: ''
		});
	});
});

describe('Repository credential assignment', () => {
	it('adds a credential picker before authentication', () => {
		const fields = repositoryFieldsWithCredentials(
			[backendFormField('name', 'Name'), backendFormField('authType', 'Authentication')],
			[https]
		);
		assert.deepEqual(
			fields.map((field) => field.id),
			['name', 'credentialId', 'authType']
		);
		const type = fields[1]?.type;
		assert.equal(type?.kind, 'choice');
		if (type?.kind !== 'choice') return;
		assert.deepEqual(type.options, ['', 'c1']);
		assert.equal(choiceLabel('', type.labels), 'None');
		assert.equal(choiceLabel('c1', type.labels), 'GitHub · github.com');
	});

	it('drops inline authentication when a credential is chosen', () => {
		assert.deepEqual(
			repositoryCredentialBody({
				name: 'repo',
				credentialId: 'c1',
				authType: 'http',
				username: 'me',
				token: 't',
				sshKey: 'k'
			}),
			{ name: 'repo', credentialId: 'c1' }
		);
	});

	it('detaches only when a credential was assigned', () => {
		assert.deepEqual(
			repositoryCredentialBody({ credentialId: '', authType: 'none' }, { credentialId: 'c1' }),
			{ credentialId: '', authType: 'none' }
		);
		assert.deepEqual(repositoryCredentialBody({ credentialId: '', authType: 'none' }, {}), {
			authType: 'none'
		});
	});
});
