import { create } from 'zustand';

import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { cachedClient } from '@/core/networking/use-cached-client';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UpdaterResult } from '@/sdk/models/updater/Updater';
import { useClientManager } from '@/stores/client-manager';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

import { useOperationStore, type TrackedOperation } from './operation-store';

export type ContainerDeploymentKind = 'containerRedeploy' | 'containerUpdate';

export type UpdateTarget = { id: string; name: string };

type ContainerDeploymentState = {
	isRunning: boolean;
	start: (args: {
		kind: ContainerDeploymentKind;
		envID: EnvironmentID;
		targetID: string;
		targetName: string;
		environmentName: string;
		updateTargets?: UpdateTarget[];
		onRecreated?: (id: string) => void;
		presentSheet?: () => void;
	}) => boolean;
};

const verb: Record<ContainerDeploymentKind, string> = {
	containerRedeploy: 'Redeploy',
	containerUpdate: 'Update'
};
const kindSymbol: Record<ContainerDeploymentKind, string> = {
	containerRedeploy: 'arrow.triangle.2.circlepath',
	containerUpdate: 'arrow.up.circle.fill'
};
const kindPhase: Record<ContainerDeploymentKind, string> = {
	containerRedeploy: 'Redeploying',
	containerUpdate: 'Updating'
};

function failureMessages(result: UpdaterResult): string[] {
	return result.items.flatMap((item) =>
		item.error ? [`${item.resourceName ?? item.resourceId}: ${item.error}`] : []
	);
}

function isContainerOperationRunning(operation: TrackedOperation | undefined): boolean {
	return (
		operation?.status.kind === 'running' &&
		(operation.kind === 'containerRedeploy' || operation.kind === 'containerUpdate')
	);
}

export const useContainerDeploymentStore = create<ContainerDeploymentState>(() => ({
	isRunning: isContainerOperationRunning(useOperationStore.getState().operation),

	start: ({
		kind,
		envID,
		targetID,
		targetName,
		environmentName,
		updateTargets = [],
		onRecreated,
		presentSheet
	}) => {
		const baseClient = useClientManager.getState().client;
		if (!baseClient) return false;
		const targets: UpdateTarget[] =
			kind === 'containerUpdate'
				? updateTargets.length > 0
					? updateTargets
					: [{ id: targetID, name: targetName }]
				: [];
		const dedupeKey =
			kind === 'containerRedeploy'
				? `container-redeploy:${envID}:${targetID}`
				: `container-update:${envID}:${targets
						.map((t) => t.id)
						.sort()
						.join(',')}`;
		const title = `${verb[kind]} ${targetName}`;
		let recreatedID: string | undefined;

		return useOperationStore.getState().start({
			kind,
			dedupeKey,
			envID,
			targetID,
			targetName,
			environmentName,
			title,
			reopenLabel: `${title} · ${environmentName}`,
			systemImage: kindSymbol[kind],
			initialPhase: kindPhase[kind],
			presentation: 'status',
			presentSheet,
			presentImmediately: false,
			run: async (ctx) => {
				recreatedID = undefined;
				const activeClient = useClientManager.getState().client;
				if (!activeClient) throw new Error('Not connected');
				const client = activeClient.withSignal(ctx.signal);

				if (kind === 'containerRedeploy') {
					ctx.setPhase('Redeploying');
					ctx.setStatusDetail(`Redeploying ${targetName}…`);
					ctx.append(`Redeploying ${targetName}…`, false);
					const redeployed = await client.containers.redeploy({ envID, id: targetID });
					recreatedID = redeployed.id || undefined;
					ctx.append(`Redeployed ${targetName}`, false);
					ctx.setStatusDetail(`Redeployed ${targetName}`);
					return;
				}

				const failures: string[] = [];
				for (const [index, target] of targets.entries()) {
					if (ctx.signal.aborted) throw new Error('Cancelled');
					if (targets.length > 1) {
						ctx.setProgress(index / targets.length);
						ctx.setPhase(`Updating ${index + 1}/${targets.length}`);
						ctx.setStatusDetail(`Updating ${target.name}…`);
						ctx.setToastTitle(`Updating ${target.name}`);
					} else {
						ctx.setPhase('Updating');
						ctx.setStatusDetail(`Updating ${target.name}…`);
					}
					ctx.append(`Updating ${target.name}…`, false);
					try {
						const result = await client.updater.updateContainer({
							containerId: target.id,
							envID
						});
						const itemErrors = failureMessages(result);
						if (itemErrors.length > 0) {
							for (const message of itemErrors) ctx.append(message, true);
							failures.push(...itemErrors);
						} else {
							ctx.append(`Updated ${target.name}`, false);
						}
					} catch (error) {
						if (isCancellation(error) || ctx.signal.aborted) throw error;
						const message = `${target.name}: ${friendlyErrorMessage(error)}`;
						ctx.append(message, true);
						failures.push(message);
					}
					if (targets.length > 1) ctx.setProgress((index + 1) / targets.length);
				}

				const first = failures[0];
				if (first !== undefined) {
					const summary = failures.length > 1 ? `${first} (+${failures.length - 1} more)` : first;
					throw new Error(summary);
				}
				const [only, ...others] = targets;
				ctx.setStatusDetail(
					only && others.length === 0
						? `Updated ${only.name}`
						: `Updated ${targets.length} containers`
				);
			},
			onSuccess: async () => {
				const activeClient = useClientManager.getState().client ?? baseClient;
				const cached = cachedClient();
				const envPath = (suffix: string) => activeClient.rest.environmentPath(envID, suffix);
				cached?.invalidate(
					envID,
					kind === 'containerRedeploy'
						? [envPath('containers'), envPath('containers/*')]
						: [
								envPath('containers'),
								envPath('containers/*'),
								envPath('images') + '*',
								envPath('images/*')
							]
				);
				const markChanged = useResourceMutationStore.getState().markChanged;
				markChanged('containers', envID);
				if (kind === 'containerUpdate') {
					markChanged('images', envID);
					markChanged('projects', envID);
					await useImageUpdateCountStore
						.getState()
						.refreshCount(envID, activeClient, useClientManager.getState().currentUser?.id);
				}
				if (recreatedID !== undefined) onRecreated?.(recreatedID);
			},
			onFailure: () => {
				useResourceMutationStore.getState().markChanged('containers', envID);
			}
		});
	}
}));

useOperationStore.subscribe((state, previous) => {
	if (state.operation === previous.operation) return;
	const running = isContainerOperationRunning(state.operation);
	if (useContainerDeploymentStore.getState().isRunning !== running)
		useContainerDeploymentStore.setState({ isRunning: running });
});
