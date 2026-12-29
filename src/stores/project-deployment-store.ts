import { create } from 'zustand';

import { cachedClient } from '@/core/networking/use-cached-client';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { DeployOptions } from '@/sdk/models/project/Project';
import { useClientManager } from '@/stores/client-manager';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';
import type { DeploymentOperation } from '@/ui/components/install-stream.types';

import {
	beginDeploymentProgress,
	deploymentPlan,
	reportDeploymentFailure,
	resetDeploymentProgress
} from './deployment-progress-store';
import {
	streamOperationEvents,
	useOperationStore,
	type OperationRunContext,
	type TrackedOperation
} from './operation-store';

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

type DeploymentTarget = { envID: EnvironmentID; projectID: string };

const loadPlan = (client: ArcaneClient, target: DeploymentTarget) =>
	client.projects.runtime(target).then(deploymentPlan, () => undefined);

async function runDeployment(
	ctx: OperationRunContext,
	args: {
		kind: ProjectDeploymentKind;
		target: DeploymentTarget;
		projectName: string;
		deployOptions?: DeployOptions;
	}
) {
	const activeClient = useClientManager.getState().client;
	if (!activeClient) return;
	const { kind, target } = args;
	const client = activeClient.withSignal(ctx.signal);
	const progress =
		kind === 'build' ? undefined : beginDeploymentProgress({ kind, projectName: args.projectName });
	const stream =
		kind === 'up'
			? client.projects.deployStream({ ...target, options: args.deployOptions })
			: kind === 'redeploy'
				? client.projects.redeployStream(target)
				: kind === 'pull'
					? client.projects.pullImagesStream(target)
					: client.projects.buildStream(target);
	if (progress) void loadPlan(client, target).then(progress.setPlan);
	try {
		await streamOperationEvents(stream.withSignal(ctx.signal), ctx, {
			trackBuildSteps: kind === 'build',
			onEvent: progress?.apply
		});
	} catch (error) {
		if (progress) reportDeploymentFailure(progress, error, ctx.signal);
		throw error;
	}
	if (!progress) return;
	if (ctx.signal.aborted) {
		progress.cancel();
		return;
	}
	progress.succeed();
	if (kind !== 'pull') void loadPlan(activeClient, target).then(progress.reconcile);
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
			run: (ctx) =>
				runDeployment(ctx, {
					kind,
					target: { envID, projectID: targetID },
					projectName: targetName,
					deployOptions
				}),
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
	if (!state.operation && previous.operation) resetDeploymentProgress();
	const nextOperation = asProjectOperation(state.operation);
	const current = useProjectDeploymentStore.getState();
	if (current.operation !== nextOperation || current.isSheetPresented !== state.isSheetPresented) {
		useProjectDeploymentStore.setState({
			operation: nextOperation,
			isSheetPresented: state.isSheetPresented
		});
	}
});
