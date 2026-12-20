import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import type { LiveActivityToken } from '../../../modules/arcane-widget-bridge';
import { ActivityToastScope } from '@/features/settings/app/activity-toast-scope';
import { createLiveActivityRelay } from '../live-activity-relay';

const creds = {
	relayURL: 'https://example.test',
	installationId: 'ins',
	installationSecret: 'secret',
	deviceToken: 'alert',
	apnsEnvironment: 'sandbox',
	bindings: {
		one: { channelId: 'a', recipientId: 'r1', deviceId: 'd1' },
		two: { channelId: 'b', recipientId: 'r2', deviceId: 'd2' }
	}
};
const activity = { kind: 'activity', channelId: 'b', activityId: 'deploy-42' } as const;
const path = '/v1/installations/ins/live-activity-tokens';
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup() {
	const markers = new Set<string>();
	const request = vi.fn(async () => {});
	const stop = vi.fn();
	const listen = vi.fn((_callback: (event: LiveActivityToken) => void) => stop);
	const endUnpairedActivities = vi.fn(async (_channels: string[]) => {});
	const setIssue = vi.fn();
	const relay = createLiveActivityRelay({
		listen,
		endUnpairedActivities,
		request,
		setIssue,
		storage: {
			bool: (key) => markers.has(key),
			set: (key) => markers.add(key),
			remove: (key) => markers.delete(key)
		}
	});
	return { relay, request, listen, stop, endUnpairedActivities, setIssue };
}

describe('Live Activity relay', () => {
	it('requires All Activities, an authorized pairing and iOS Live Activities', async () => {
		const { relay, listen, request, endUnpairedActivities } = setup();
		relay.sync(creds, ActivityToastScope.defaultValue, 'authorized', true);
		relay.sync(creds, 'all', 'denied', true);
		relay.sync(creds, 'all', 'authorized', false);
		relay.sync(undefined, 'all', 'authorized', true);
		await flush();
		assert.equal(listen.mock.calls.length, 0);
		assert.equal(request.mock.calls.length, 0);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [[]]);
	});

	it('fans out starts but scopes updates, rotation and dismissal to the signed channel', async () => {
		const { relay, listen, request, endUnpairedActivities } = setup();
		relay.sync(creds, 'all', 'authorized', true);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [['a', 'b']]);
		const send = listen.mock.calls[0]![0];
		send({ kind: 'start', pushToken: 'start' });
		send({ ...activity, channelId: 'unknown', pushToken: 'wrong' });
		send({ ...activity, activityId: '', pushToken: 'wrong' });
		send({ ...activity, pushToken: 'first' });
		send({ ...activity, pushToken: 'first' });
		send({ ...activity, pushToken: 'second' });
		send(activity);
		await flush();
		assert.deepEqual(request.mock.calls, [
			[creds, 'PUT', path, { recipientId: 'r1', pushToken: 'start' }],
			[creds, 'PUT', path, { recipientId: 'r2', pushToken: 'start' }],
			[creds, 'PUT', path, { recipientId: 'r2', activityId: 'deploy-42', pushToken: 'first' }],
			[creds, 'PUT', path, { recipientId: 'r2', activityId: 'deploy-42', pushToken: 'second' }],
			[creds, 'DELETE', path, { recipientId: 'r2', activityId: 'deploy-42' }]
		]);
	});

	it('keeps the observer on foreground and removes unpaired channels', async () => {
		const { relay, listen, stop, request, endUnpairedActivities } = setup();
		relay.sync(creds, 'all', 'authorized', true);
		relay.sync(creds, 'all', 'authorized', true);
		assert.equal(listen.mock.calls.length, 1);
		relay.sync({ ...creds, bindings: { one: creds.bindings.one } }, 'all', 'authorized', true);
		assert.equal(stop.mock.calls.length, 1);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [['a']]);
		listen.mock.calls[0]![0]({ ...activity, pushToken: 'old' });
		listen.mock.calls[1]![0]({ ...activity, pushToken: 'unpaired' });
		await flush();
		assert.equal(request.mock.calls.length, 0);
	});

	it('stops immediately, orders cleanup after an in-flight write and retries failed opt-out', async () => {
		const { relay, listen, stop, request, endUnpairedActivities, setIssue } = setup();
		relay.sync(creds, 'all', 'provisional', true);
		const send = listen.mock.calls[0]![0];
		const pending = Promise.withResolvers<void>();
		request
			.mockImplementationOnce(() => pending.promise)
			.mockRejectedValueOnce(new Error('offline'));
		send({ ...activity, pushToken: 'first' });
		await flush();
		relay.sync(creds, 'userInitiated', 'authorized', true);
		send({ ...activity, pushToken: 'late' });
		assert.equal(stop.mock.calls.length, 1);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [[]]);
		assert.equal(request.mock.calls.length, 1);
		pending.resolve();
		await flush();
		assert.deepEqual(setIssue.mock.lastCall, ['cleanup']);
		relay.sync(creds, 'userInitiated', 'authorized', true);
		await flush();
		const clear = [creds, 'DELETE', path, { recipientId: 'r2', all: true }];
		assert.deepEqual(request.mock.calls.slice(1), [clear, clear]);
	});
});
