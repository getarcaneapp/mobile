import { useCallback, useEffect, useState } from 'react';

import type { EnvironmentID } from '@/sdk/client/environment';
import type { SwarmInfo } from '@/sdk/models/swarm/SwarmInfo';
import { useClientManager } from '@/stores/client-manager';

import { useOnChange } from '@/features/containers/hooks';

import { latestRun } from './latest-run';
import { loadHub } from './load-swarm-hub';
import { useSwarmVersion } from './swarm-common';

export function useSwarmHub(environmentID: EnvironmentID) {
	const client = useClientManager((s) => s.client);
	const [isActive, setIsActive] = useState<boolean>();
	const [info, setInfo] = useState<SwarmInfo>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [isChecking, setIsChecking] = useState(false);
	const [beginLoad] = useState(latestRun);
	const swarmVersion = useSwarmVersion(environmentID);

	const load = useCallback(async () => {
		const current = useClientManager.getState().client;
		if (!current) return;
		const isCurrent = beginLoad();
		const next = await loadHub(current, environmentID);
		if (!isCurrent()) return;
		if (next.isActive !== undefined) {
			setIsActive(next.isActive);
			setInfo(next.info);
		}
		setErrorMessage(next.errorMessage);
	}, [beginLoad, environmentID]);

	useEffect(() => {
		void load();
	}, [load, client]);
	useOnChange(swarmVersion, () => void load());

	const checkAgain = () => {
		setIsChecking(true);
		void load().finally(() => setIsChecking(false));
	};

	return { isActive, info, errorMessage, isChecking, load, checkAgain };
}
