import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import { startLiveActivityTest } from '../live-activity-test';

const bridge = vi.hoisted(() => ({
	isLinked: true,
	areActivitiesEnabled: vi.fn(() => true),
	startActivity: vi.fn(async (): Promise<string | undefined> => 'sample'),
	endActivity: vi.fn(async () => {})
}));
vi.mock('../../../modules/arcane-widget-bridge', () => ({ ArcaneWidgetBridge: bridge }));

describe('Live Activity test', () => {
	it('explains disabled access and reports native failures without blocking retry', async () => {
		bridge.areActivitiesEnabled.mockReturnValueOnce(false);
		await assert.rejects(startLiveActivityTest(), /iOS Settings/);
		assert.equal(bridge.startActivity.mock.calls.length, 0);
		bridge.startActivity.mockRejectedValueOnce(new Error('Activity limit reached'));
		await assert.rejects(startLiveActivityTest(), /Activity limit reached/);
		bridge.startActivity.mockResolvedValueOnce(undefined);
		await assert.rejects(startLiveActivityTest(), /Live Activity/);
	});

	it('prevents overlapping tests and ends only the sample after 30 seconds', async () => {
		vi.useFakeTimers();
		try {
			bridge.startActivity.mockClear();
			const first = startLiveActivityTest();
			await assert.rejects(startLiveActivityTest(), /already/);
			await first;
			assert.equal(bridge.startActivity.mock.calls.length, 1);
			await vi.advanceTimersByTimeAsync(29999);
			assert.equal(bridge.endActivity.mock.calls.length, 0);
			await vi.advanceTimersByTimeAsync(1);
			assert.deepEqual(bridge.endActivity.mock.calls, [['sample', undefined, 0]]);
		} finally {
			vi.useRealTimers();
		}
	});
});
