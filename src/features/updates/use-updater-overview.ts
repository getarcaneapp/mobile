import { useCallback, useEffect, useState } from 'react';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UpdaterOverview } from '@/sdk/models/updater/Updater';
import { useClientManager } from '@/stores/client-manager';

import type { OverviewRange } from './updater-overview-logic';

async function fetchOverview(client: ArcaneClient, environmentID: EnvironmentID, days: number) {
	try {
		return await client.updater.overview({ envID: environmentID, days });
	} catch {
		return undefined;
	}
}

export function useUpdaterOverview(environmentID: EnvironmentID) {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const [days, setDays] = useState<OverviewRange>(30);
	const [loaded, setLoaded] = useState<{
		client: ArcaneClient;
		environmentID: EnvironmentID;
		overview: UpdaterOverview | undefined;
	}>();
	const [revision, setRevision] = useState(0);

	useEffect(() => {
		if (!client || !isV3) return;
		let cancelled = false;
		void fetchOverview(client, environmentID, days).then((overview) => {
			if (!cancelled) setLoaded({ client, environmentID, overview });
		});
		return () => {
			cancelled = true;
		};
	}, [client, isV3, environmentID, days, revision]);

	const reload = useCallback(() => setRevision((value) => value + 1), []);

	const overview =
		isV3 && loaded?.client === client && loaded?.environmentID === environmentID
			? loaded.overview
			: undefined;

	return { overview, days, setDays, reload };
}

export type UpdaterOverviewModel = ReturnType<typeof useUpdaterOverview>;
