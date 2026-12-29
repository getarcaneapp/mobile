import { useEffect } from 'react';
import { create } from 'zustand';

import { usePermission } from '@/core/auth/permissions';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';

const useTimeZones = create<{ zones: Readonly<Record<string, string>> }>(() => ({ zones: {} }));

const zoneKey = (session: string, environmentID: EnvironmentID) => `${session}|${environmentID}`;

export function rememberServerTimeZone(environmentID: EnvironmentID, timeZone: string | undefined) {
	const key = zoneKey(useClientManager.getState().cacheSessionIdentity, environmentID);
	const { zones } = useTimeZones.getState();
	if (timeZone && zones[key] !== timeZone)
		useTimeZones.setState({ zones: { ...zones, [key]: timeZone } });
}

async function loadTimeZone(client: ArcaneClient, session: string, environmentID: EnvironmentID) {
	try {
		const { timezone } = await client.jobs.list({ envID: environmentID });
		if (session === useClientManager.getState().cacheSessionIdentity)
			rememberServerTimeZone(environmentID, timezone);
	} catch {}
}

export function useServerTimeZone(environmentID: EnvironmentID | undefined): string | undefined {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const session = useClientManager((s) => s.cacheSessionIdentity);
	const canList = usePermission('jobs:list', environmentID ?? null);
	const timeZone = useTimeZones((s) =>
		environmentID === undefined ? undefined : s.zones[zoneKey(session, environmentID)]
	);
	const target = isV3 && canList && timeZone === undefined ? environmentID : undefined;

	useEffect(() => {
		if (client && target !== undefined) void loadTimeZone(client, session, target);
	}, [client, session, target]);

	return isV3 ? timeZone : undefined;
}
