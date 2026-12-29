import { useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { swarmChanged, useCan } from './swarm-common';

export function useSwarmLeave(
	environmentID: EnvironmentID,
	{ forceOnly = false, onLeft = () => {} }: { forceOnly?: boolean; onLeft?: () => void }
) {
	const can = useCan(environmentID);
	const [isConfirming, setIsConfirming] = useState(false);
	const [isLeaving, setIsLeaving] = useState(false);

	const leave = async (force: boolean) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsLeaving(true);
		await withCleanup(
			async () => {
				try {
					await client.swarm.leave({ force, envID: environmentID });
					swarmChanged(environmentID);
					showToast(Toasts.success('Left the swarm'));
					onLeft();
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
			},
			() => setIsLeaving(false)
		);
	};

	const forceLeave = { title: 'Force Leave', action: () => void leave(true) };

	useDeleteConfirmation(isConfirming, setIsConfirming, {
		title: 'Leave Swarm',
		message:
			'A manager must be forced to leave, which can break quorum for the rest of the cluster.',
		icon: 'rectangle.portrait.and.arrow.right',
		actions: forceOnly
			? [forceLeave]
			: [{ title: 'Leave', action: () => void leave(false) }, forceLeave],
		dismissOnConfirm: !forceOnly
	});

	return {
		canLeave: can(Permission.Swarm.leave),
		isLeaving,
		requestLeave: () => setIsConfirming(true)
	};
}
