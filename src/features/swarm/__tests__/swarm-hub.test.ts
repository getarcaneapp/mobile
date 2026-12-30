import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { ArcaneError } from '@/sdk/errors/ArcaneError';
import { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { SwarmInfo, SwarmRuntimeStatus } from '@/sdk/models/swarm/SwarmInfo';

import { latestRun } from '../latest-run';
import { createHubLoader, loadHub, mergeHub, type SwarmHubClient } from '../load-swarm-hub';

const info = { id: 'swarm-1' } as SwarmInfo;
const notEnabled = ArcaneError.conflict('Swarm mode is not enabled');
const managerRequired = ArcaneError.forbidden('Swarm manager access required');
const lockedError = ArcaneError.conflict('the swarm on this node is locked');

type Server = {
	info?: SwarmInfo | Error;
	status?: SwarmRuntimeStatus | Error;
	nodeState?: string | Error;
};

const answer = async <T>(value: T | Error | undefined): Promise<T> => {
	if (value === undefined) throw new Error('unexpected request');
	if (value instanceof Error) throw value;
	return value;
};

function serverClient(server: Server) {
	const dockerInfo = vi.fn(async () =>
		DockerInfo.decode({
			success: true,
			Swarm: { LocalNodeState: await answer(server.nodeState) }
		})
	);
	const client: SwarmHubClient = {
		swarm: { info: () => answer(server.info), status: () => answer(server.status) },
		system: { dockerInfo }
	};
	return { client, dockerInfo };
}

const load = (server: Server) => loadHub(serverClient(server).client, '0');

it('lets a newer load supersede one that is still running', () => {
	const begin = latestRun();
	const first = begin();
	expect(first()).toBe(true);
	const second = begin();
	expect(first()).toBe(false);
	expect(second()).toBe(true);
});

describe('swarm hub states', () => {
	it('shows the swarm when its details load', async () => {
		expect(await load({ info })).toEqual({ state: 'active', info });
	});

	it('reports why cluster details are missing on a node that is not a manager', async () => {
		const { client, dockerInfo } = serverClient({
			info: managerRequired,
			status: { enabled: true, locked: false }
		});
		expect(await loadHub(client, '0')).toEqual({
			state: 'active',
			errorMessage: 'Swarm manager access required'
		});
		expect(dockerInfo).not.toHaveBeenCalled();
	});

	it('leaves the swarm state unknown when the agent cannot be reached', async () => {
		const hub = await load({ info: new Error('unreachable'), status: new Error('unreachable') });
		expect(hub).toEqual({ state: 'unavailable', errorMessage: 'unreachable' });
	});

	it('trusts the locked flag from v3.5.1 on and offers a forced leave', async () => {
		const { client, dockerInfo } = serverClient({
			info: lockedError,
			status: { enabled: false, locked: true }
		});
		expect(await loadHub(client, '0')).toEqual({ state: 'locked', canForceLeave: true });
		expect(dockerInfo).not.toHaveBeenCalled();
	});

	it.each([
		['v3.4.0 to v3.5.0', { enabled: false }],
		['v2 and v3.0 to v3.3 started while locked', { enabled: false }],
		['v2 and v3.0 to v3.3 with a stale stored state', { enabled: true }]
	])('finds a locked swarm through Docker on %s', async (_, status) => {
		expect(await load({ info: notEnabled, status, nodeState: 'locked' })).toEqual({
			state: 'locked',
			canForceLeave: false
		});
	});

	it.each([{ enabled: false }, { enabled: true }])(
		'does not claim to know when an older server hides the Docker state: %o',
		async (status) => {
			expect(await load({ info: notEnabled, status, nodeState: ArcaneError.forbidden() })).toEqual({
				state: 'uncertain'
			});
		}
	);

	it('trusts a newer server that says the swarm is not locked', async () => {
		expect(
			await load({
				info: notEnabled,
				status: { enabled: false, locked: false },
				nodeState: ArcaneError.forbidden()
			})
		).toEqual({ state: 'inactive' });
	});

	it('reports a host that is not in a swarm', async () => {
		expect(
			await load({ info: notEnabled, status: { enabled: false }, nodeState: 'inactive' })
		).toEqual({ state: 'inactive' });
	});

	it('reports a swarm that is still starting', async () => {
		const status = { enabled: false, locked: false };
		expect(await load({ info: notEnabled, status, nodeState: 'pending' })).toEqual({
			state: 'starting'
		});
		expect(await load({ info: notEnabled, status, nodeState: 'active' })).toEqual({
			state: 'starting'
		});
	});

	it('recognizes a worker whose stored state was never updated', async () => {
		expect(
			await load({ info: managerRequired, status: { enabled: false }, nodeState: 'active' })
		).toEqual({ state: 'active', errorMessage: 'Swarm manager access required' });
	});

	it('reports a swarm Docker could not start', async () => {
		const hub = await load({
			info: notEnabled,
			status: { enabled: false, locked: false },
			nodeState: 'error'
		});
		expect(hub.state).toBe('unavailable');
	});
});

describe('keeping the page while a refresh fails', () => {
	const failure = { state: 'unavailable', errorMessage: 'offline' } as const;

	it('keeps an active swarm on screen with the error', () => {
		expect(mergeHub({ state: 'active', info }, failure)).toEqual({
			state: 'active',
			info,
			errorMessage: 'offline'
		});
	});

	it('replaces every other state', () => {
		expect(mergeHub({ state: 'locked', canForceLeave: true }, failure)).toBe(failure);
		expect(mergeHub(undefined, failure)).toBe(failure);
	});
});

describe('after unlocking', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());

	const locked: Server = { info: lockedError, status: { enabled: false, locked: true } };
	const pending: Server = {
		info: notEnabled,
		status: { enabled: false, locked: false },
		nodeState: 'pending'
	};
	const electing: Server = {
		info: managerRequired,
		status: { enabled: true, locked: false }
	};

	function sequence(...servers: Server[]) {
		let index = 0;
		const current = () => servers[Math.min(index, servers.length - 1)] ?? {};
		const request = vi.fn(async () => {
			const result = current().info;
			if (result instanceof Error) throw result;
			return answer(result);
		});
		const client: SwarmHubClient = {
			swarm: { info: request, status: () => answer(current().status) },
			system: {
				dockerInfo: async () => {
					const state = await answer(current().nodeState);
					return DockerInfo.decode({ Swarm: { LocalNodeState: state } });
				}
			}
		};
		return { client, request, advance: () => (index += 1) };
	}

	it('waits through locked, pending and electing until the swarm is ready', async () => {
		const { client, request, advance } = sequence(locked, pending, electing, { info });
		const loader = createHubLoader();
		loader.expectActive();
		const settled = vi.fn();
		const result = loader.load(client, '0').then((hub) => {
			settled();
			return hub;
		});
		for (let step = 0; step < 3; step += 1) {
			await vi.advanceTimersByTimeAsync(500);
			expect(settled).not.toHaveBeenCalled();
			advance();
			await vi.advanceTimersByTimeAsync(500);
		}
		expect(await result).toEqual({ state: 'active', info });
		expect(request).toHaveBeenCalledTimes(4);
	});

	it('goes back to answering at once when the swarm is ready', async () => {
		const loader = createHubLoader();
		loader.expectActive();
		await loader.load(sequence({ info }).client, '0');
		expect(await loader.load(sequence(locked).client, '0')).toEqual({
			state: 'locked',
			canForceLeave: true
		});
	});

	it('keeps waiting when a change event starts another load', async () => {
		const { client, advance } = sequence(pending, { info });
		const loader = createHubLoader();
		loader.expectActive();
		const first = loader.load(client, '0');
		await vi.advanceTimersByTimeAsync(500);
		const second = loader.load(client, '0');
		await vi.advanceTimersByTimeAsync(500);
		advance();
		await vi.advanceTimersByTimeAsync(1000);
		expect(await first).toBeUndefined();
		expect(await second).toEqual({ state: 'active', info });
	});

	it.each([
		['pending', pending, { state: 'starting' }],
		[
			'not in a swarm',
			{ info: notEnabled, status: { enabled: false, locked: false }, nodeState: 'inactive' },
			{ state: 'starting' }
		],
		['locked', locked, { state: 'locked', canForceLeave: true }]
	])('stops waiting after 20 seconds when the swarm is still %s', async (_, server, expected) => {
		const loader = createHubLoader();
		loader.expectActive();
		const result = loader.load(sequence(server as Server).client, '0');
		await vi.advanceTimersByTimeAsync(20_000);
		expect(await result).toEqual(expected);
	});

	it('stops asking once the page closes', async () => {
		const { client, request } = sequence(pending);
		const loader = createHubLoader();
		loader.expectActive();
		const result = loader.load(client, '0');
		await vi.advanceTimersByTimeAsync(500);
		loader.cancel();
		await vi.advanceTimersByTimeAsync(5000);
		expect(await result).toBeUndefined();
		expect(request).toHaveBeenCalledTimes(1);
	});
});
