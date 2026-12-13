import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { ArcaneNotFoundError } from '@/sdk/errors/ArcaneError';

import {
	hostnameBatches,
	SwarmTaskHostnameStore,
	type HostnameTarget
} from '../swarm-task-hostnames';

const task = (environmentID: string, id: string): HostnameTarget => ({
	environmentID,
	container: { id, labels: { 'com.docker.swarm.task.id': `task-${id}` } }
});

function fakeClient(respond: (envID: string, ids: string[]) => Record<string, string>) {
	const calls: string[][] = [];
	const client = {
		transport: {},
		containers: {
			swarmTaskHostnames: async ({
				envID,
				containerIDs
			}: {
				envID: string;
				containerIDs: string[];
			}) => {
				calls.push(containerIDs);
				return respond(envID, containerIDs);
			}
		}
	};
	return { client: client as unknown as ArcaneClient, calls };
}

describe('swarm task hostnames', () => {
	it('batches unknown swarm tasks per environment', () => {
		const targets = [
			...Array.from({ length: 150 }, (_, index) => task('1', `c${index}`)),
			task('2', 'x'),
			task('2', 'x'),
			{ environmentID: '2', container: { id: 'plain', labels: {} } },
			task('3', 'y')
		];
		const batches = hostnameBatches(
			targets,
			(key) => key === '1/c0',
			(environmentID) => environmentID === '3'
		);
		assert.deepEqual(
			batches.get('1')?.map((ids) => ids.length),
			[100, 49]
		);
		assert.deepEqual(batches.get('2'), [['x']]);
		assert.equal(batches.has('3'), false);
	});

	it('stores hostnames and skips containers already loaded', async () => {
		const store = new SwarmTaskHostnameStore();
		const { client, calls } = fakeClient((_env, ids) =>
			Object.fromEntries(ids.map((id) => [id, id === 'a' ? 'web-1' : '']))
		);
		let notified = 0;
		store.subscribe(() => {
			notified += 1;
		});
		await store.load(client, [task('1', 'a'), task('1', 'b')]);
		assert.equal(store.hostname('1', 'a'), 'web-1');
		assert.equal(store.hostname('1', 'b'), undefined);
		assert.equal(notified, 1);
		await store.load(client, [task('1', 'a'), task('1', 'b')]);
		assert.equal(calls.length, 1);
	});

	it('stops asking environments without the endpoint', async () => {
		const store = new SwarmTaskHostnameStore();
		const { client, calls } = fakeClient(() => {
			throw new ArcaneNotFoundError();
		});
		await store.load(client, [task('1', 'a')]);
		await store.load(client, [task('1', 'b')], true);
		assert.equal(calls.length, 1);
		assert.equal(store.hostname('1', 'a'), undefined);
	});
});
