import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';

import { swarmNodeState, type NodeStateClient } from './load-swarm-hub';

type UnlockClient = NodeStateClient & { swarm: Pick<ArcaneClient['swarm'], 'unlock'> };

async function unlockFailure(
	client: UnlockClient,
	environmentID: EnvironmentID,
	key: string,
	error: unknown
): Promise<string> {
	const message = friendlyErrorMessage(error);
	if (/invalid key/i.test(message)) return 'Wrong unlock key. Check it and try again.';
	if (isArcaneError(error, 'conflict')) {
		if (/not locked/i.test(message)) return 'This swarm is already unlocked.';
		if ((await swarmNodeState(client, environmentID)) === 'locked')
			return "This agent's Arcane version can't unlock a swarm. Update it, or run docker swarm unlock on the host.";
	}
	return message.includes(key) ? "Couldn't unlock the swarm." : message;
}

export async function unlockSwarm(
	client: UnlockClient,
	environmentID: EnvironmentID,
	key: string
): Promise<string | undefined> {
	try {
		await client.swarm.unlock({ key, envID: environmentID });
		return undefined;
	} catch (error) {
		return unlockFailure(client, environmentID, key, error);
	}
}
