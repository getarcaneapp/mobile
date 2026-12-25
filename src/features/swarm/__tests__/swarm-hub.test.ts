import { expect, it } from 'vite-plus/test';

import { latestRun } from '../latest-run';
import { loadHub } from '../load-swarm-hub';

const swarmClient = (status: () => Promise<{ enabled: boolean }>) => ({
	swarm: { info: () => Promise.reject(new Error('not a manager')), status }
});

it('lets a newer load supersede one that is still running', () => {
	const begin = latestRun();
	const first = begin();
	expect(first()).toBe(true);
	const second = begin();
	expect(first()).toBe(false);
	expect(second()).toBe(true);
});

it('reports why cluster details are missing on a node that is not a manager', async () => {
	const hub = await loadHub(
		swarmClient(async () => ({ enabled: true })),
		'0'
	);
	expect(hub.isActive).toBe(true);
	expect(hub.errorMessage).toBeDefined();
});

it('offers setup without an error when the engine is not in a swarm', async () => {
	const hub = await loadHub(
		swarmClient(async () => ({ enabled: false })),
		'0'
	);
	expect(hub).toEqual({ isActive: false, errorMessage: undefined });
});

it('leaves the swarm state unknown when the agent cannot be reached', async () => {
	const hub = await loadHub(
		swarmClient(() => Promise.reject(new Error('unreachable'))),
		'0'
	);
	expect(hub.isActive).toBeUndefined();
	expect(hub.errorMessage).toBeDefined();
});
