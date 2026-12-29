import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { SwarmInfo, SwarmRuntimeStatus } from '@/sdk/models/swarm/SwarmInfo';

import { latestRun } from './latest-run';

export type SwarmHub =
	| { state: 'active'; info?: SwarmInfo; errorMessage?: string }
	| { state: 'locked'; canForceLeave: boolean }
	| { state: 'starting' }
	| { state: 'inactive' }
	| { state: 'uncertain' }
	| { state: 'unavailable'; errorMessage: string };

export type NodeStateClient = { system: Pick<ArcaneClient['system'], 'dockerInfo'> };

export type SwarmHubClient = NodeStateClient & {
	swarm: Pick<ArcaneClient['swarm'], 'info' | 'status'>;
};

const readyPollMs = 1000;
const readyTimeoutMs = 20_000;

export async function swarmNodeState(
	client: NodeStateClient,
	environmentID: EnvironmentID
): Promise<string | undefined> {
	try {
		return DockerInfo.swarmNodeState(await client.system.dockerInfo({ envID: environmentID }));
	} catch {
		return undefined;
	}
}

async function hubWithoutInfo(
	client: SwarmHubClient,
	environmentID: EnvironmentID,
	infoError: unknown
): Promise<SwarmHub> {
	let status: SwarmRuntimeStatus;
	try {
		status = await client.swarm.status({ envID: environmentID });
	} catch (error) {
		return { state: 'unavailable', errorMessage: friendlyErrorMessage(error) };
	}
	if (status.locked) return { state: 'locked', canForceLeave: true };

	const isRefused = isArcaneError(infoError, 'conflict');
	const active: SwarmHub = { state: 'active', errorMessage: friendlyErrorMessage(infoError) };
	if (status.enabled && !isRefused) return active;

	switch (await swarmNodeState(client, environmentID)) {
		case 'locked':
			return { state: 'locked', canForceLeave: false };
		case 'pending':
			return { state: 'starting' };
		case 'active':
			return isRefused ? { state: 'starting' } : active;
		case 'inactive':
			return { state: 'inactive' };
		case 'error':
			return {
				state: 'unavailable',
				errorMessage: "Docker couldn't start the swarm on this agent."
			};
		default:
			return { state: status.locked === undefined ? 'uncertain' : 'inactive' };
	}
}

export async function loadHub(
	client: SwarmHubClient,
	environmentID: EnvironmentID
): Promise<SwarmHub> {
	try {
		return { state: 'active', info: await client.swarm.info({ envID: environmentID }) };
	} catch (error) {
		return hubWithoutInfo(client, environmentID, error);
	}
}

export function mergeHub(previous: SwarmHub | undefined, next: SwarmHub): SwarmHub {
	return next.state === 'unavailable' && previous?.state === 'active'
		? { ...previous, errorMessage: next.errorMessage }
		: next;
}

export function createHubLoader() {
	const begin = latestRun();
	let readyBy: number | undefined;
	return {
		expectActive() {
			readyBy = Date.now() + readyTimeoutMs;
		},
		cancel() {
			begin();
		},
		async load(
			client: SwarmHubClient,
			environmentID: EnvironmentID
		): Promise<SwarmHub | undefined> {
			const isCurrent = begin();
			for (;;) {
				const hub = await loadHub(client, environmentID);
				if (!isCurrent()) return undefined;
				if (readyBy === undefined) return hub;
				if (hub.state === 'active' && hub.info) {
					readyBy = undefined;
					return hub;
				}
				if (Date.now() >= readyBy) {
					readyBy = undefined;
					return hub.state === 'inactive' || hub.state === 'uncertain'
						? { state: 'starting' }
						: hub;
				}
				await new Promise((resolve) => setTimeout(resolve, readyPollMs));
				if (!isCurrent()) return undefined;
			}
		}
	};
}
