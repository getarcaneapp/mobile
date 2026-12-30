import { useState } from 'react';

import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { swarmChanged, useCan } from './swarm-common';
import { unlockSwarm } from './swarm-unlock';

export function useSwarmUnlock(
	environmentID: EnvironmentID,
	{ onUnlocked, onFailed }: { onUnlocked: () => void; onFailed?: () => void }
) {
	const can = useCan(environmentID);
	const [isPresented, setIsPresented] = useState(false);
	const [key, setKey] = useState('');
	const [isUnlocking, setIsUnlocking] = useState(false);

	const close = () => {
		setIsPresented(false);
		setKey('');
	};

	const unlock = async (unlockKey: string) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsUnlocking(true);
		const failure = await unlockSwarm(client, environmentID, unlockKey);
		setIsUnlocking(false);
		if (failure !== undefined) {
			showToast(Toasts.error(failure));
			onFailed?.();
			return;
		}
		onUnlocked();
		swarmChanged(environmentID);
		showToast(Toasts.success('Swarm unlocked'));
	};

	return {
		canUnlock: can(Permission.Swarm.unlock),
		isUnlocking,
		isPresented,
		setIsPresented,
		key,
		setKey,
		begin: () => {
			setKey('');
			setIsPresented(true);
		},
		cancel: close,
		commit: () => {
			const unlockKey = key.trim();
			close();
			if (unlockKey !== '' && !isUnlocking) void unlock(unlockKey);
		}
	};
}

export type SwarmUnlockModel = ReturnType<typeof useSwarmUnlock>;
