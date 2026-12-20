import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import type { LiveActivityToken } from '../../../modules/arcane-widget-bridge';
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
	const setRegistrations = vi.fn();
	const relay = createLiveActivityRelay({
		listen,
		endUnpairedActivities,
		request,
		setIssue,
		setRegistrations,
		storage: {
			bool: (key) => markers.has(key),
			set: (key) => markers.add(key),
			remove: (key) => markers.delete(key)
		}
	});
	return { relay, request, listen, stop, endUnpairedActivities, setIssue, setRegistrations };
}

describe('Live Activity relay', () => {
	it('requires an authorized pairing and Live Activities enabled', async () => {
		const { relay, listen, request, endUnpairedActivities } = setup();
		relay.sync(creds, 'denied', true);
		relay.sync(creds, 'authorized', false);
		relay.sync(undefined, 'authorized', true);
		await flush();
		assert.equal(listen.mock.calls.length, 0);
		assert.equal(request.mock.calls.length, 0);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [[]]);
	});

	it('fans out starts but scopes updates, rotation and dismissal to the signed channel', async () => {
		const { relay, listen, request, endUnpairedActivities } = setup();
		relay.sync(creds, 'authorized', true);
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

	it('confirms each start token only after acceptance and retries the selected pairing', async () => {
		const { relay, listen, request, setRegistrations } = setup();
		relay.sync(creds, 'authorized', true);
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'waiting', r2: 'waiting' }]);
		const token = { kind: 'start', pushToken: 'current' } as const;
		request.mockRejectedValueOnce(new Error('offline'));
		listen.mock.calls[0]![0](token);
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'registering', r2: 'registering' }]);
		await flush();
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'failed', r2: 'registered' }]);
		relay.retry('r1');
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'waiting', r2: 'registered' }]);
		listen.mock.calls[1]![0](token);
		await flush();
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'registered', r2: 'registered' }]);
		relay.retry('r2');
		listen.mock.calls[2]![0](token);
		await flush();
		assert.deepEqual(request.mock.calls.slice(2), [
			[creds, 'PUT', path, { recipientId: 'r1', pushToken: 'current' }],
			[creds, 'PUT', path, { recipientId: 'r2', pushToken: 'current' }]
		]);
	});

	it('ignores activity updates and stale start responses after opting out', async () => {
		const { relay, listen, request, setRegistrations } = setup();
		relay.sync(creds, 'authorized', true);
		const send = listen.mock.calls[0]![0];
		send({ ...activity, pushToken: 'update' });
		await flush();
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'waiting', r2: 'waiting' }]);
		const pending = Promise.withResolvers<void>();
		request.mockImplementationOnce(() => pending.promise);
		send({ kind: 'start', pushToken: 'first' });
		await flush();
		relay.sync(creds, 'authorized', false);
		relay.retry('r1');
		pending.resolve();
		await flush();
		assert.equal(listen.mock.calls.length, 1);
		assert.deepEqual(setRegistrations.mock.lastCall, [{}]);
	});

	it('keeps waiting without a token and ignores completion for a superseded token', async () => {
		const { relay, listen, request, setRegistrations } = setup();
		relay.sync({ ...creds, bindings: { one: creds.bindings.one } }, 'authorized', true);
		relay.retry('r1');
		const send = listen.mock.calls[1]![0];
		send({ kind: 'start', pushToken: '' });
		await flush();
		assert.equal(request.mock.calls.length, 0);
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'waiting' }]);
		const old = Promise.withResolvers<void>();
		const current = Promise.withResolvers<void>();
		request.mockImplementationOnce(() => old.promise).mockImplementationOnce(() => current.promise);
		send({ kind: 'start', pushToken: 'old' });
		await flush();
		relay.retry('r1');
		assert.equal(listen.mock.calls.length, 2);
		send({ kind: 'start', pushToken: 'new' });
		old.resolve();
		await flush();
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'registering' }]);
		current.resolve();
		await flush();
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'registered' }]);
	});

	it('refreshes a stale start registration on resume without repeating rapid foreground writes', async () => {
		const { relay, listen, request } = setup();
		const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
		try {
			const paired = { ...creds, bindings: { one: creds.bindings.one } };
			relay.sync(paired, 'authorized', true);
			const token = { kind: 'start', pushToken: 'current' } as const;
			listen.mock.calls[0]![0](token);
			await flush();
			now.mockReturnValue(5000);
			relay.sync(paired, 'authorized', true);
			assert.equal(listen.mock.calls.length, 1);
			now.mockReturnValue(62000);
			relay.sync(paired, 'authorized', true);
			listen.mock.calls[1]![0](token);
			await flush();
			assert.deepEqual(request.mock.calls, [
				[paired, 'PUT', path, { recipientId: 'r1', pushToken: 'current' }],
				[paired, 'PUT', path, { recipientId: 'r1', pushToken: 'current' }]
			]);
		} finally {
			now.mockRestore();
		}
	});

	it('keeps the observer on foreground and removes unpaired channels', async () => {
		const { relay, listen, stop, request, endUnpairedActivities } = setup();
		relay.sync(creds, 'authorized', true);
		relay.sync(creds, 'authorized', true);
		assert.equal(listen.mock.calls.length, 1);
		relay.sync({ ...creds, bindings: { one: creds.bindings.one } }, 'authorized', true);
		assert.equal(stop.mock.calls.length, 1);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [['a']]);
		listen.mock.calls[0]![0]({ ...activity, pushToken: 'old' });
		listen.mock.calls[1]![0]({ ...activity, pushToken: 'unpaired' });
		await flush();
		assert.equal(request.mock.calls.length, 0);
	});

	it('clears registered tokens when Live Activities are disabled while push stays authorized', async () => {
		const { relay, listen, request, endUnpairedActivities, setRegistrations } = setup();
		relay.sync(creds, 'authorized', true);
		listen.mock.calls[0]![0]({ kind: 'start', pushToken: 'token' });
		await flush();
		relay.sync(creds, 'authorized', false);
		await flush();
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [[]]);
		assert.deepEqual(setRegistrations.mock.lastCall, [{}]);
		assert.deepEqual(request.mock.calls.slice(2), [
			[creds, 'DELETE', path, { recipientId: 'r1', all: true }],
			[creds, 'DELETE', path, { recipientId: 'r2', all: true }]
		]);
		relay.sync(creds, 'authorized', true);
		assert.equal(listen.mock.calls.length, 2);
		assert.deepEqual(setRegistrations.mock.lastCall, [{ r1: 'waiting', r2: 'waiting' }]);
	});

	it('stops immediately, orders cleanup after an in-flight write and retries failed opt-out', async () => {
		const { relay, listen, stop, request, endUnpairedActivities, setIssue } = setup();
		relay.sync(creds, 'provisional', true);
		const send = listen.mock.calls[0]![0];
		const pending = Promise.withResolvers<void>();
		request
			.mockImplementationOnce(() => pending.promise)
			.mockRejectedValueOnce(new Error('offline'));
		send({ ...activity, pushToken: 'first' });
		await flush();
		relay.sync(creds, 'authorized', false);
		send({ ...activity, pushToken: 'late' });
		assert.equal(stop.mock.calls.length, 1);
		assert.deepEqual(endUnpairedActivities.mock.lastCall, [[]]);
		assert.equal(request.mock.calls.length, 1);
		pending.resolve();
		await flush();
		assert.deepEqual(setIssue.mock.lastCall, ['cleanup']);
		relay.sync(creds, 'authorized', false);
		await flush();
		const clear = [creds, 'DELETE', path, { recipientId: 'r2', all: true }];
		assert.deepEqual(request.mock.calls.slice(1), [clear, clear]);
	});
});
