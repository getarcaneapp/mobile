import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import {
	PatchDeployment,
	type PatchDeploymentDecision
} from '@/sdk/models/updater/PatchDeployment';
import { useClientManager } from '@/stores/client-manager';
import { presentDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

export const patchDecisionTitle: Record<PatchDeploymentDecision, string> = {
	approve: 'Approve',
	reject: 'Reject',
	rollback: 'Roll Back'
};

const decisionMessage: Record<PatchDeploymentDecision, string> = {
	approve: 'Deploys the patched image to this workload.',
	reject: 'Keeps the current image and discards this proposal.',
	rollback: 'Restores the image the workload used before patching.'
};

const decisionDone: Record<PatchDeploymentDecision, string> = {
	approve: 'Patch deployed',
	reject: 'Patch rejected',
	rollback: 'Patch rolled back'
};

export function patchDeploymentStatusTitle(status: string): string {
	switch (status) {
		case 'pending':
			return 'Awaiting Approval';
		case 'deployed':
			return 'Deployed';
		case 'rolled_back':
			return 'Rolled Back';
		case 'rejected':
			return 'Rejected';
		default:
			return status === '' ? 'Unknown' : status;
	}
}

export function patchDeploymentSubtitle(deployment: PatchDeployment): string {
	const target =
		deployment.status === 'rolled_back' ? deployment.previousRef : deployment.patchedRef;
	return [patchDeploymentStatusTitle(deployment.status), target].filter(Boolean).join(' · ');
}

export function sortPatchDeployments(deployments: readonly PatchDeployment[]): PatchDeployment[] {
	return [...deployments].sort((a, b) => {
		const pending = Number(b.status === 'pending') - Number(a.status === 'pending');
		return pending !== 0 ? pending : a.workload.localeCompare(b.workload);
	});
}

export function usePatchDeploymentsAvailable(environmentID: EnvironmentID): boolean {
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canRead = usePermission(Permission.ImageUpdates.read, environmentID);
	return isV3 && canRead;
}

export function usePatchDeployments(environmentID: EnvironmentID) {
	const client = useClientManager((s) => s.client);
	const available = usePatchDeploymentsAvailable(environmentID);
	const canDecide = usePermission(Permission.ImageUpdates.apply, environmentID);
	const [deployments, setDeployments] = useState<PatchDeployment[]>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [busyID, setBusyID] = useState<string>();

	const load = useCallback(async () => {
		if (!client || !available) return;
		try {
			const rows = await client.updater.patchDeployments({ envID: environmentID });
			setDeployments(sortPatchDeployments(rows));
			setErrorMessage(undefined);
		} catch (error) {
			setErrorMessage(friendlyErrorMessage(error));
		}
	}, [client, available, environmentID]);

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load])
	);

	const decide = async (deployment: PatchDeployment, decision: PatchDeploymentDecision) => {
		if (!client || busyID !== undefined) return;
		setBusyID(deployment.id);
		await withCleanup(
			async () => {
				try {
					await client.updater.decidePatchDeployment({
						id: deployment.id,
						decision,
						envID: environmentID
					});
					showToast(Toasts.success(decisionDone[decision]));
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
				await load();
			},
			() => setBusyID(undefined)
		);
	};

	const confirm = (deployment: PatchDeployment, decision: PatchDeploymentDecision) =>
		presentDeleteConfirmation({
			title: `${patchDecisionTitle[decision]} ${deployment.workload}?`,
			message: decisionMessage[decision],
			icon: null,
			actions: [
				{
					title: patchDecisionTitle[decision],
					role: decision === 'approve' ? null : 'destructive',
					action: () => void decide(deployment, decision)
				}
			]
		});

	return {
		available,
		deployments: deployments ?? [],
		isLoaded: deployments !== undefined,
		errorMessage,
		busyID,
		refresh: load,
		decisions: (deployment: PatchDeployment) =>
			canDecide ? PatchDeployment.decisions(deployment) : [],
		confirm
	};
}

export type PatchDeploymentsModel = ReturnType<typeof usePatchDeployments>;
