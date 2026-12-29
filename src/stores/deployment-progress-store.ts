import { create } from 'zustand';

import {
	createDeploymentTracker,
	type DeploymentKind,
	type DeploymentPlan,
	type DeploymentSnapshot
} from '@/core/deployment-progress';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { ArcaneError, type ArcaneErrorKind } from '@/sdk/errors/ArcaneError';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import type { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';

export type DeploymentProgressState = DeploymentSnapshot & { isLoading: boolean };

export type DeploymentProgressSession = {
	apply: (event: OperationStreamEvent) => void;
	setPlan: (plan: DeploymentPlan | undefined) => void;
	reconcile: (plan: DeploymentPlan | undefined) => void;
	succeed: () => void;
	fail: (message: string) => void;
	cancel: () => void;
	lose: (message: string) => void;
};

const idle: DeploymentProgressState = {
	order: [],
	services: {},
	message: undefined,
	isLoading: false
};
const defaultFlushDelayMs = 100;

export const useDeploymentProgressStore = create<DeploymentProgressState>(() => idle);

let currentSession: object | undefined;

const connectionErrors = new Set<ArcaneErrorKind>(['transport', 'decoding', 'unknown']);

export function resetDeploymentProgress() {
	currentSession = undefined;
	useDeploymentProgressStore.setState(idle);
}

export function deploymentPlan(details: ProjectDetails): DeploymentPlan {
	const runtime = details.runtimeServices ?? [];
	const isConfigured = runtime.some((service) => service.serviceConfig !== undefined);
	const services = new Map<string, DeploymentPlan['services'][number]>();
	for (const service of runtime) {
		const config = service.serviceConfig;
		if (service.name === '' || (isConfigured && !config)) continue;
		const planned = services.get(service.name) ?? {
			name: service.name,
			image: config?.image || (config?.build ? undefined : service.image) || undefined,
			builds: config?.build !== undefined && config.build !== null,
			containerNames: config?.container_name ? [config.container_name] : [],
			containers: []
		};
		if (service.containerName && !planned.containerNames.includes(service.containerName))
			planned.containerNames.push(service.containerName);
		planned.containers.push({ name: service.containerName, status: service.status });
		services.set(service.name, planned);
	}
	return { composeName: details.composeName || undefined, services: [...services.values()] };
}

export function beginDeploymentProgress(options: {
	kind: DeploymentKind;
	projectName: string;
	flushDelayMs?: number;
}): DeploymentProgressSession {
	const session = {};
	const tracker = createDeploymentTracker(options);
	const flushDelayMs = options.flushDelayMs ?? defaultFlushDelayMs;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let isPlanPending = true;

	currentSession = session;
	useDeploymentProgressStore.setState({ ...idle, isLoading: true });

	const flush = () => {
		if (timer) clearTimeout(timer);
		timer = undefined;
		if (currentSession !== session) return;
		const { order, services, message } = tracker.snapshot();
		const isLoading = isPlanPending && order.length === 0;
		const current = useDeploymentProgressStore.getState();
		if (
			current.order === order &&
			current.services === services &&
			current.message === message &&
			current.isLoading === isLoading
		)
			return;
		useDeploymentProgressStore.setState({ order, services, message, isLoading });
	};

	const settle = (update: () => void) => {
		update();
		flush();
	};

	return {
		apply: (event) => {
			tracker.apply(event);
			timer ??= setTimeout(flush, flushDelayMs);
		},
		setPlan: (plan) =>
			settle(() => {
				isPlanPending = false;
				if (plan) tracker.setPlan(plan);
			}),
		reconcile: (plan) =>
			settle(() => {
				isPlanPending = false;
				tracker.reconcile(plan);
			}),
		succeed: () => settle(tracker.succeed),
		fail: (message) => settle(() => tracker.fail(message)),
		cancel: () => settle(tracker.cancel),
		lose: (message) => settle(() => tracker.lose(message))
	};
}

export function reportDeploymentFailure(
	progress: DeploymentProgressSession,
	error: unknown,
	signal: AbortSignal
) {
	if (signal.aborted || isCancellation(error)) progress.cancel();
	else if (error instanceof ArcaneError && !connectionErrors.has(error.kind))
		progress.fail(friendlyErrorMessage(error));
	else progress.lose(friendlyErrorMessage(error));
}
