import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import { updaterStatusText, updaterStatusTint } from '../updates-logic';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, key) => String(key) })
}));

describe('updater status labels', () => {
	it('labels backend status values', () => {
		assert.equal(updaterStatusText({ status: 'up_to_date' }), 'Up to Date');
		assert.equal(updaterStatusText({ status: 'update_available' }), 'Available');
		assert.equal(updaterStatusText({ status: 'restarted' }), 'Restarted');
		assert.equal(updaterStatusText({ status: 'blocked' }), 'Blocked');
		assert.equal(updaterStatusText({ status: 'checked' }), 'Checked');
	});

	it('prefers error and applied flags over the status', () => {
		assert.equal(updaterStatusText({ status: 'up_to_date', error: 'boom' }), 'Failed');
		assert.equal(updaterStatusText({ status: 'checked', updateApplied: true }), 'Updated');
	});

	it('tints blocked and restarted rows', () => {
		assert.equal(updaterStatusTint({ status: 'blocked' }, false), 'orange');
		assert.equal(updaterStatusTint({ status: 'restarted' }, false), 'green');
	});
});
