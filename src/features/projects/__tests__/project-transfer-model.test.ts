import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import type { ProjectTransferCheck } from '@/sdk/models/project/ProjectTransfer';
import { ProjectTransferPreflight } from '@/sdk/models/project/ProjectTransfer';

import {
	projectTransferTargets,
	selectedTransferTarget,
	sortedTransferChecks,
	transferMissingResource,
	transferRequest,
	transferRequestIsComplete,
	transferRequestKey,
	transferSummary
} from '../project-transfer-model';

const environments = [
	{ id: '0', name: 'Local', status: 'online', enabled: true },
	{ id: '1', name: 'Edge', status: 'Online', enabled: true },
	{ id: '2', name: 'Down', status: 'offline', enabled: true },
	{ id: '3', name: 'Disabled', status: 'online', enabled: false },
	{ id: '4', name: 'Locked', status: 'online', enabled: true }
];

describe('projectTransferTargets', () => {
	it('keeps other enabled, online environments the user can deploy to', () => {
		const can = (perm: string, envID?: string | null) => envID !== '4' || perm !== 'volumes:read';
		assert.deepEqual(
			projectTransferTargets(environments, '0', can).map((environment) => environment.id),
			['1']
		);
	});
});

describe('selectedTransferTarget', () => {
	const targets = [{ id: '1' }, { id: '2' }];

	it('keeps a preselected agent and falls back to the first one', () => {
		assert.equal(selectedTransferTarget(targets, '2'), '2');
		assert.equal(selectedTransferTarget(targets, ''), '1');
		assert.equal(selectedTransferTarget(targets, '9'), '1');
		assert.equal(selectedTransferTarget([], '2'), '');
	});
});

describe('transferRequest', () => {
	it('trims the name and keys every option', () => {
		const request = transferRequest({
			targetEnvironmentID: '1',
			mode: 'move',
			name: '  web  ',
			includeVolumes: true,
			start: false
		});
		assert.deepEqual(request, {
			targetEnvironmentId: '1',
			mode: 'move',
			name: 'web',
			includeVolumes: true,
			start: false
		});
		assert.equal(transferRequestIsComplete(request), true);
		assert.equal(transferRequestIsComplete({ ...request, name: '' }), false);
		assert.notEqual(transferRequestKey(request), transferRequestKey({ ...request, start: true }));
	});

	it('summarizes the transfer', () => {
		assert.equal(
			transferSummary({ mode: 'copy', projectName: 'web', environmentName: 'Edge', name: 'web2' }),
			'Copy web to Edge as web2.'
		);
	});
});

describe('transfer checks', () => {
	const checks: ProjectTransferCheck[] = [
		{ code: 'source_running', severity: 'warning', message: 'w1' },
		{ code: 'external_volume_missing', severity: 'error', message: 'e1', resource: 'data' },
		{ code: 'external_network_missing', severity: 'error', message: 'e2', resource: 'proxy' },
		{ code: 'name_taken', severity: 'error', message: 'e3' }
	];

	it('lists errors first in their original order', () => {
		assert.deepEqual(
			sortedTransferChecks(checks).map((check) => check.message),
			['e1', 'e2', 'e3', 'w1']
		);
	});

	it('offers to create missing external resources the user may create', () => {
		const can = (perm: string) => perm === 'volumes:create';
		assert.deepEqual(transferMissingResource(checks[1]!, '1', can), {
			targetEnvironmentId: '1',
			kind: 'volume',
			name: 'data'
		});
		assert.equal(transferMissingResource(checks[2]!, '1', can), undefined);
		assert.equal(
			transferMissingResource(checks[3]!, '1', () => true),
			undefined
		);
		assert.equal(
			transferMissingResource(checks[1]!, '', () => true),
			undefined
		);
	});

	it('decodes preflights with null lists', () => {
		assert.deepEqual(ProjectTransferPreflight.decode({ projectName: 'web', allowed: true }), {
			projectName: 'web',
			volumes: [],
			checks: [],
			sourceRunning: false,
			allowed: true
		});
	});
});
