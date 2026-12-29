import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { Permission } from '@/sdk/models/role/Permission';
import type { SwarmInfo } from '@/sdk/models/swarm/SwarmInfo';
import type { SwarmJoinTokens } from '@/sdk/models/swarm/SwarmJoinTokens';
import { useClientManager } from '@/stores/client-manager';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { useDismissScreen } from '@/features/projects/use-dismiss-screen';

import { capitalized, swarmDate, useCan } from './swarm-common';
import { useSwarmLeave } from './use-swarm-leave';
import { useSwarmUnlock } from './use-swarm-unlock';

type TokenRole = 'worker' | 'manager';

export function useSwarmCluster() {
	const { envID = '0' } = useLocalSearchParams<{ envID?: string }>();
	const environmentID = envID;
	const dismissScreen = useDismissScreen();
	const client = useClientManager((s) => s.client);
	const [info, setInfo] = useState<SwarmInfo>();
	const [tokens, setTokens] = useState<SwarmJoinTokens>();
	const [unlockKey, setUnlockKey] = useState<string>();
	const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set());
	const [errorMessage, setErrorMessage] = useState<string>();
	const [pendingRotation, setPendingRotation] = useState<TokenRole>();
	const canUnlock = useCan(environmentID)(Permission.Swarm.unlock);

	const load = useCallback(async () => {
		const current = useClientManager.getState().client;
		if (!current) return;
		try {
			setInfo(await current.swarm.info({ envID: environmentID }));
			if (canUnlock) setTokens(await current.swarm.joinTokens({ envID: environmentID }));
			setErrorMessage(undefined);
		} catch (error) {
			setErrorMessage(friendlyErrorMessage(error));
		}
	}, [environmentID, canUnlock]);

	useEffect(() => {
		void load();
	}, [load, client]);

	const unlock = useSwarmUnlock(environmentID, { onUnlocked: () => void load() });
	const { canLeave, isLeaving, requestLeave } = useSwarmLeave(environmentID, {
		onLeft: dismissScreen
	});

	const toggleRevealed = (title: string) =>
		setRevealed((current) => {
			const next = new Set(current);
			if (next.has(title)) next.delete(title);
			else next.add(title);
			return next;
		});

	const loadUnlockKey = async () => {
		const current = useClientManager.getState().client;
		if (!current) return;
		try {
			const response = await current.swarm.unlockKey({ envID: environmentID });
			setUnlockKey(response.unlockKey);
			setRevealed((r) => new Set([...r, 'Unlock Key']));
		} catch (error) {
			showToast(Toasts.error(friendlyErrorMessage(error)));
		}
	};

	const rotate = async (role: TokenRole) => {
		const current = useClientManager.getState().client;
		if (!current) return;
		try {
			await current.swarm.rotateJoinTokens({
				request: { rotateWorkerToken: role === 'worker', rotateManagerToken: role === 'manager' },
				envID: environmentID
			});
			setTokens(await current.swarm.joinTokens({ envID: environmentID }));
			showToast(Toasts.success(`${capitalized(role)} token rotated`));
		} catch (error) {
			showToast(Toasts.error(friendlyErrorMessage(error)));
		}
	};

	useItemDeleteConfirmation(pendingRotation, setPendingRotation, (role) => ({
		title: `Rotate ${capitalized(role)} Token`,
		message: `The current ${role} token stops working. Nodes already in the swarm aren't affected.`,
		icon: 'arrow.triangle.2.circlepath',
		actions: [{ title: 'Rotate', action: () => void rotate(role) }],
		dismissOnConfirm: false
	}));

	return {
		info,
		tokens,
		unlockKey,
		revealed,
		errorMessage,
		unlock,
		canLeave,
		isLeaving,
		requestLeave,
		load,
		createdText: info ? swarmDate(info.createdAt) : '',
		updatedText: info ? swarmDate(info.updatedAt) : '',
		toggleRevealed,
		loadUnlockKey: () => void loadUnlockKey(),
		requestRotation: (role: TokenRole) => setPendingRotation(role)
	};
}

export type SwarmClusterModel = ReturnType<typeof useSwarmCluster>;

export const maskedToken = '•'.repeat(24);
