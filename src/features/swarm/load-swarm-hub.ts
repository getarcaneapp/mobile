import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { SwarmInfo } from '@/sdk/models/swarm/SwarmInfo';

type SwarmHubState = { isActive?: boolean; info?: SwarmInfo; errorMessage?: string };

export async function loadHub(
	client: { swarm: Pick<ArcaneClient['swarm'], 'info' | 'status'> },
	environmentID: EnvironmentID
): Promise<SwarmHubState> {
	try {
		return { isActive: true, info: await client.swarm.info({ envID: environmentID }) };
	} catch (infoError) {
		try {
			const { enabled } = await client.swarm.status({ envID: environmentID });
			return {
				isActive: enabled,
				errorMessage: enabled ? friendlyErrorMessage(infoError) : undefined
			};
		} catch (error) {
			return { errorMessage: friendlyErrorMessage(error) };
		}
	}
}
