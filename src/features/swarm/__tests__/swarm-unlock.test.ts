import { expect, it } from 'vite-plus/test';

import { arcaneErrorFrom } from '@/sdk/errors/ArcaneError';
import { DockerInfo } from '@/sdk/models/system/DockerInfo';

import { unlockSwarm } from '../swarm-unlock';

const key = 'SWMKEY-1-secret';
const problem = (status: number, detail: string) =>
	arcaneErrorFrom(status, JSON.stringify({ title: 'Error', status, detail }));

const unlock = (error?: Error, nodeState = 'locked') =>
	unlockSwarm(
		{
			swarm: {
				unlock: async () => {
					if (error) throw error;
				}
			},
			system: {
				dockerInfo: async () => DockerInfo.decode({ Swarm: { LocalNodeState: nodeState } })
			}
		},
		'0',
		key
	);

it('reports nothing when the swarm unlocks', async () => {
	expect(await unlock()).toBeUndefined();
});

it.each([
	'failed to unlock swarm: Error response from daemon: swarm could not be unlocked: invalid key provided',
	'failed to unlock swarm: Error response from daemon: invalid key string'
])('explains a wrong key: %s', async (detail) => {
	expect(await unlock(problem(400, detail))).toBe('Wrong unlock key. Check it and try again.');
});

it('explains a swarm that is already unlocked', async () => {
	const detail = 'failed to unlock swarm: Error response from daemon: swarm is not locked';
	expect(await unlock(problem(409, detail))).toBe('This swarm is already unlocked.');
});

it('explains servers before v2.17.0 that refuse to unlock a locked swarm', async () => {
	const refusal = problem(409, 'Swarm mode is not enabled');
	expect(await unlock(refusal)).toBe(
		"This agent's Arcane version can't unlock a swarm. Update it, or run docker swarm unlock on the host."
	);
	expect(await unlock(refusal, 'inactive')).toBe('Swarm mode is not enabled');
});

it('never repeats the key in an error', async () => {
	expect(await unlock(problem(500, `could not use ${key}`))).toBe("Couldn't unlock the swarm.");
	expect(await unlock(new Error(`bad body {"key":"${key}"}`))).toBe("Couldn't unlock the swarm.");
});
