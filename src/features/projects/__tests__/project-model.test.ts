import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

import { projectIsPartiallyRunning, projectIsRunning } from '../project-model';

describe('projectIsRunning', () => {
	it('counts the statuses the backend treats as running', () => {
		for (const status of ['running', 'Partially Running', 'deploying', 'restarting']) {
			assert.equal(projectIsRunning({ status }), true, status);
		}
		for (const status of ['stopped', 'exited', 'unknown', 'stopping']) {
			assert.equal(projectIsRunning({ status }), false, status);
		}
	});

	it('detects partially running projects', () => {
		assert.equal(projectIsPartiallyRunning({ status: 'partially running' }), true);
		assert.equal(projectIsPartiallyRunning({ status: 'running' }), false);
	});
});
