import { create } from 'zustand';

import { cachedClient } from '@/core/networking/use-cached-client';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { DeployOptions } from '@/sdk/models/project/Project';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import type { DeploymentOperation } from '@/ui/components/install-stream.types';

import { streamOperationEvents, useOperationStore, type TrackedOperation } from './operation-store';

export type ProjectDeploymentKind = 'up' | 'redeploy' | 'pull' | 'build';

const verb: Record<ProjectDeploymentKind, string> = {
	up: 'Deploy',
	redeploy: 'Redeploy',
	pull: 'Pull Images',
	build: 'Build Images'
};
const kindSymbol: Record<ProjectDeploymentKind, string> = {
	up: 'shippingbox.fill',
	redeploy: 'arrow.triangle.2.circlepath',
	pull: 'arrow.down',
	build: 'hammer.fill'
};

type ProjectOperation = DeploymentOperation & {
	kind: ProjectDeploymentKind;
	envID: EnvironmentID;
	targetID: string;
	targetName: string;
	environmentName: string;
	seenPhases: string[];
};

type State = {
	operation?: ProjectOperation;
	isSheetPresented: boolean;
	isRunning: () => boolean;
	start: (args: {
		kind: ProjectDeploymentKind;
		envID: EnvironmentID;
		targetID: string;
		targetName: string;
		environmentName: string;
		deployOptions?: DeployOptions;
		presentSheet?: () => void;
	}) => boolean;
	cancel: () => void;
	abandon: () => void;
	acknowledge: () => void;
	setSheetPresented: (presented: boolean) => void;
};

function title(kind: ProjectDeploymentKind, targetName: string) {
	return kind === 'pull' || kind === 'build' ? verb[kind] : `${verb[kind]} ${targetName}`;
}

function asProjectOperation(operation: TrackedOperation | undefined): ProjectOperation | undefined {
	if (!operation || operation.kind !== 'projectDeployment' || !operation.projectKind)
		return undefined;
	return { ...operation, kind: operation.projectKind };
}

export const useProjectDeploymentStore = create<State>(() => ({
	operation: asProjectOperation(useOperationStore.getState().operation),
	isSheetPresented: useOperationStore.getState().isSheetPresented,
	isRunning: () => {
		const operation = useOperationStore.getState().operation;
		return operation?.kind === 'projectDeployment' && operation.status.kind === 'running';
	},

	start: ({ kind, envID, targetID, targetName, environmentName, deployOptions, presentSheet }) => {
		const baseClient = useClientManager.getState().client;
		if (!baseClient) return false;
		return useOperationStore.getState().start({
			kind: 'projectDeployment',
			projectKind: kind,
			dedupeKey: `project:${envID}:${targetID}:${kind}`,
			busyMessage: 'Another deployment is running',
			envID,
			targetID,
			targetName,
			environmentName,
			title: title(kind, targetName),
			reopenLabel: `${targetName} · ${environmentName}`,
			systemImage: kindSymbol[kind],
			presentation: 'stream',
			presentSheet,
			presentImmediately: presentSheet !== undefined,
			run: async (ctx) => {
				const activeClient = useClientManager.getState().client;
				if (!activeClient) return;
				const client = activeClient.withSignal(ctx.signal);
				const stream =
					kind === 'up'
						? client.projects.deployStream({ envID, projectID: targetID, options: deployOptions })
						: kind === 'redeploy'
							? client.projects.redeployStream({ envID, projectID: targetID })
							: kind === 'pull'
								? client.projects.pullImagesStream({ envID, projectID: targetID })
								: client.projects.buildStream({ envID, projectID: targetID });
				await streamOperationEvents(stream.withSignal(ctx.signal), ctx, {
					trackBuildSteps: kind === 'build'
				});
			},
			onSuccess: () => {
				const activeClient = useClientManager.getState().client ?? baseClient;
				const cached = cachedClient();
				const envPath = (suffix: string) => activeClient.rest.environmentPath(envID, suffix);
				cached?.invalidate(envID, [
					envPath('projects') + '*',
					envPath('projects/*'),
					envPath('containers'),
					envPath('containers/*')
				]);
				useResourceMutationStore.getState().markChanged('projects', envID);
			}
		});
	},

	cancel: () => useOperationStore.getState().cancel(),
	abandon: () => useOperationStore.getState().abandon(),
	acknowledge: () => useOperationStore.getState().acknowledge(),
	setSheetPresented: (presented) => useOperationStore.getState().setSheetPresented(presented)
}));

useOperationStore.subscribe((state, previous) => {
	if (
		state.operation === previous.operation &&
		state.isSheetPresented === previous.isSheetPresented
	)
		return;
	const nextOperation = asProjectOperation(state.operation);
	const current = useProjectDeploymentStore.getState();
	if (current.operation !== nextOperation || current.isSheetPresented !== state.isSheetPresented) {
		useProjectDeploymentStore.setState({
			operation: nextOperation,
			isSheetPresented: state.isSheetPresented
		});
	}
});
