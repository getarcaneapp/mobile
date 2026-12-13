import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));
vi.mock('@/features/settings/shared/settings-routes', () => ({
	settingsPayloads: {},
	useSettingsNavigation: () => ({})
}));

import { choiceLabel, formBody } from '../../dynamic-resources/dynamic-resource';
import { gitOpsSyncEditFields, gitOpsSyncFields } from '../gitops-routes';
import { envVariableCount, GitOpsSyncDetails } from '../gitops-sync-details';

describe('GitOps redeploy policy', () => {
	it('reads the policy and falls back to redeployAfterSync', () => {
		const never = GitOpsSyncDetails.fromValues({ redeployPolicy: 'never' }, 's');
		assert.equal(never.redeployPolicy, 'never');
		assert.equal(GitOpsSyncDetails.redeployDescription(never), 'Never (Files Only)');
		const legacy = GitOpsSyncDetails.fromValues({ redeployAfterSync: true }, 's');
		assert.equal(legacy.redeployPolicy, undefined);
		assert.equal(GitOpsSyncDetails.redeployDescription(legacy), 'Always');
		assert.equal(
			GitOpsSyncDetails.redeployDescription(GitOpsSyncDetails.fromValues({}, 's')),
			'When Running'
		);
	});

	it('offers never only for project targets', () => {
		const project = GitOpsSyncDetails.fromValues({ targetType: 'project' }, 's');
		const stack = GitOpsSyncDetails.fromValues({ targetType: 'swarm_stack' }, 's');
		assert.deepEqual(GitOpsSyncDetails.redeployPolicyOptions(project), [
			'running',
			'always',
			'never'
		]);
		assert.deepEqual(GitOpsSyncDetails.redeployPolicyOptions(stack), ['running', 'always']);
	});

	it('reads the compose override and counts sync variables', () => {
		const sync = GitOpsSyncDetails.fromValues(
			{ composeOverridePath: ' deploy/override.yml ', envContent: '# c\nA=1\n\nB=2\nbad' },
			's'
		);
		assert.equal(sync.composeOverridePath, 'deploy/override.yml');
		assert.equal(sync.envVariableCount, 2);
		assert.equal(envVariableCount(undefined), 0);
	});
});

describe('gitOpsSyncEditFields', () => {
	it('keeps the base fields on servers without redeploy policies', () => {
		const sync = GitOpsSyncDetails.fromValues({}, 's');
		assert.equal(gitOpsSyncEditFields({ redeployAfterSync: true }, sync), gitOpsSyncFields);
	});

	it('adds override, variables and policy for deploy syncs', () => {
		const sync = GitOpsSyncDetails.fromValues({ mode: 'deploy', redeployPolicy: 'running' }, 's');
		const ids = gitOpsSyncEditFields({ redeployPolicy: 'running' }, sync).map((field) => field.id);
		assert.deepEqual(ids.slice(gitOpsSyncFields.length), [
			'composeOverridePath',
			'envContent',
			'redeployPolicy'
		]);
	});

	it('omits the override for bidirectional syncs', () => {
		const sync = GitOpsSyncDetails.fromValues({ mode: 'bidirectional' }, 's');
		const ids = gitOpsSyncEditFields({ redeployPolicy: 'running' }, sync).map((field) => field.id);
		assert.equal(ids.includes('composeOverridePath'), false);
		assert.equal(ids.includes('redeployPolicy'), true);
	});

	it('sends cleared values and labels choices', () => {
		const sync = GitOpsSyncDetails.fromValues({ mode: 'deploy' }, 's');
		const fields = gitOpsSyncEditFields({ redeployPolicy: 'never' }, sync);
		const body = formBody(
			{ name: 'app', composeOverridePath: '  ', envContent: '', redeployPolicy: 'never' },
			{},
			fields
		);
		assert.equal(body.composeOverridePath, '');
		assert.equal(body.envContent, '');
		assert.equal(body.redeployPolicy, 'never');
		assert.equal('branch' in body, false);
		const policy = fields.find((field) => field.id === 'redeployPolicy');
		assert.ok(policy?.type.kind === 'choice');
		assert.equal(choiceLabel('never', policy.type.labels), 'Never (Files Only)');
		assert.equal(choiceLabel('ssh'), 'SSH');
	});
});
