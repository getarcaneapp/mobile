import { useCallback, useEffect, useState } from 'react';

import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';

import { useOnChange } from '@/features/containers/hooks';

import { createHubLoader, mergeHub, type SwarmHub } from './load-swarm-hub';
import { useSwarmVersion } from './swarm-common';
import { swarmHubNotice } from './swarm-hub-notice';
import { useSwarmLeave } from './use-swarm-leave';
import { useSwarmUnlock } from './use-swarm-unlock';

export function useSwarmHub(environmentID: EnvironmentID, environmentName: string) {
	const client = useClientManager((s) => s.client);
	const [hub, setHub] = useState<SwarmHub>();
	const [isChecking, setIsChecking] = useState(false);
	const [loader] = useState(createHubLoader);
	const swarmVersion = useSwarmVersion(environmentID);

	const load = useCallback(async () => {
		const current = useClientManager.getState().client;
		if (!current) return;
		const next = await loader.load(current, environmentID);
		if (next) setHub((previous) => mergeHub(previous, next));
	}, [loader, environmentID]);

	useEffect(() => {
		void load();
		return () => loader.cancel();
	}, [load, loader, client]);
	useOnChange(swarmVersion, () => void load());

	const checkAgain = () => {
		setIsChecking(true);
		void load().finally(() => setIsChecking(false));
	};

	const unlock = useSwarmUnlock(environmentID, {
		onUnlocked: () => {
			loader.expectActive();
			setHub(undefined);
		},
		onFailed: () => void load()
	});
	const leave = useSwarmLeave(environmentID, { forceOnly: true });

	return {
		active: hub?.state === 'active' ? hub : undefined,
		notice: hub && swarmHubNotice(hub, { environmentName, isChecking, checkAgain, unlock, leave }),
		unlock,
		load
	};
}
