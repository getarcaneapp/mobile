import { useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type {
	ProjectTransferCheck,
	ProjectTransferMode,
	ProjectTransferPreflight,
	ProjectTransferRequest,
	ProjectTransferResource
} from '@/sdk/models/project/ProjectTransfer';
import { useClientManager } from '@/stores/client-manager';
import { environmentDisplayName, useEnvironmentsStore } from '@/stores/environments-store';
import { showToast, Toasts } from '@/ui/toast';

import { routePayloads, type ProjectTransferPayload } from './project-routes';
import {
	projectTransferTargets,
	selectedTransferTarget,
	sortedTransferChecks,
	transferCheckID,
	transferMissingResource,
	transferRequest,
	transferRequestIsComplete,
	transferRequestKey,
	transferStartedMessage,
	transferSummary
} from './project-transfer-model';
import { useProjectTransferSupport } from './project-transfer-support';
import { useDismissScreen } from './use-dismiss-screen';

type PreflightState =
	| { key: string; kind: 'loaded'; preflight: ProjectTransferPreflight }
	| { key: string; kind: 'failed'; message: string }
	| { key: string; kind: 'unsupported' };

export type TransferCheckRow = {
	id: string;
	check: ProjectTransferCheck;
	isError: boolean;
	resource?: ProjectTransferResource;
};

const preflightDelayMs = 350;

async function loadPreflight(args: {
	client: ArcaneClient;
	envID: EnvironmentID;
	projectID: string;
	request: ProjectTransferRequest;
	key: string;
	signal: AbortSignal;
	onResult: (state: PreflightState) => void;
}) {
	try {
		const preflight = await args.client.withSignal(args.signal).projects.preflightTransfer({
			envID: args.envID,
			projectID: args.projectID,
			request: args.request
		});
		if (!args.signal.aborted) args.onResult({ key: args.key, kind: 'loaded', preflight });
	} catch (error) {
		if (args.signal.aborted || isCancellation(error)) return;
		args.onResult(
			isArcaneError(error, 'notFound')
				? { key: args.key, kind: 'unsupported' }
				: { key: args.key, kind: 'failed', message: friendlyErrorMessage(error) }
		);
	}
}

async function startTransfer(args: {
	client: ArcaneClient;
	envID: EnvironmentID;
	projectID: string;
	request: ProjectTransferRequest;
}): Promise<{ activityId: string } | { error: string }> {
	try {
		const started = await args.client.projects.startTransfer(args);
		return { activityId: started.activityId };
	} catch (error) {
		return { error: friendlyErrorMessage(error) };
	}
}

async function createResource(args: {
	client: ArcaneClient;
	envID: EnvironmentID;
	projectID: string;
	resource: ProjectTransferResource;
}): Promise<string | undefined> {
	try {
		await args.client.projects.createTransferResource(args);
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

export function useProjectTransfer() {
	const dismiss = useDismissScreen();
	const {
		envID = '0',
		projectID = '',
		token
	} = useLocalSearchParams<{ envID?: string; projectID?: string; token?: string }>();
	const [payload] = useState(() => routePayloads.get<ProjectTransferPayload>(token));
	useEffect(() => () => routePayloads.delete(token), [token]);

	const can = usePermissionCheck();
	const serverURL = useClientManager((s) => s.serverURL);
	const markUnsupported = useProjectTransferSupport((s) => s.markUnsupported);
	const environments = useEnvironmentsStore(useShallow((s) => s.enabledEnvironments()));
	const targets = projectTransferTargets(environments, envID, can);

	const projectName = payload?.projectName ?? '';
	const sourceRunning = payload?.sourceRunning ?? false;
	const [mode, setModeState] = useState<ProjectTransferMode>(payload?.initial?.mode ?? 'copy');
	const [selectedTargetID, setSelectedTargetID] = useState(
		payload?.initial?.targetEnvironmentID ?? ''
	);
	const [name, setName] = useState(projectName);
	const [includeVolumesOverride, setIncludeVolumes] = useState<boolean>();
	const [startOverride, setStart] = useState<boolean>();
	const [preflightState, setPreflightState] = useState<PreflightState>();
	const [reloadToken, setReloadToken] = useState(0);
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [creatingResource, setCreatingResource] = useState<string>();

	const targetID = selectedTransferTarget(targets, selectedTargetID);
	const target = targets.find((environment) => environment.id === targetID);
	const targetName = target ? environmentDisplayName(target) : targetID;
	const includeVolumes = includeVolumesOverride ?? mode === 'move';
	const start = startOverride ?? sourceRunning;
	const request = transferRequest({
		targetEnvironmentID: targetID,
		mode,
		name,
		includeVolumes,
		start
	});
	const key = transferRequestKey(request);
	const isComplete = transferRequestIsComplete(request);
	const current = preflightState?.key === key ? preflightState : undefined;
	const preflight = current?.kind === 'loaded' ? current.preflight : undefined;

	const runPreflight = useEffectEvent((signal: AbortSignal) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		void loadPreflight({
			client,
			envID,
			projectID,
			request,
			key,
			signal,
			onResult: (state) => {
				setPreflightState(state);
				if (state.kind === 'unsupported') markUnsupported(serverURL);
			}
		});
	});

	useEffect(() => {
		if (!isComplete) return;
		const controller = new AbortController();
		const timer = setTimeout(() => runPreflight(controller.signal), preflightDelayMs);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [key, isComplete, reloadToken]);

	const checks: TransferCheckRow[] = sortedTransferChecks(preflight?.checks ?? []).map((check) => ({
		id: transferCheckID(check),
		check,
		isError: check.severity === 'error',
		resource: transferMissingResource(check, targetID, can)
	}));

	const canSubmit =
		preflight !== undefined && preflight.allowed && !isSubmitting && creatingResource === undefined;

	const submit = async () => {
		const client = useClientManager.getState().client;
		if (!client || !canSubmit) return;
		setIsSubmitting(true);
		const result = await withCleanup(
			() => startTransfer({ client, envID, projectID, request }),
			() => setIsSubmitting(false)
		);
		if ('error' in result) {
			showToast(Toasts.error(result.error));
			return;
		}
		showToast(Toasts.success(transferStartedMessage(mode)));
		dismiss();
		payload?.onStarted(result.activityId, mode);
	};

	const create = async (resource: ProjectTransferResource) => {
		const client = useClientManager.getState().client;
		if (!client || creatingResource !== undefined) return;
		setCreatingResource(resource.name);
		const error = await withCleanup(
			() => createResource({ client, envID, projectID, resource }),
			() => setCreatingResource(undefined)
		);
		if (error !== undefined) {
			showToast(Toasts.error(error));
			return;
		}
		showToast(Toasts.success(`Created ${resource.name} on the target environment`));
		setReloadToken((value) => value + 1);
	};

	return {
		projectName,
		mode,
		setMode: (next: ProjectTransferMode) => {
			setModeState(next);
			setIncludeVolumes(undefined);
		},
		targets: targets.map((environment) => ({
			id: environment.id,
			name: environmentDisplayName(environment)
		})),
		targetID,
		setTargetID: setSelectedTargetID,
		name,
		setName,
		includeVolumes,
		setIncludeVolumes: (value: boolean) => setIncludeVolumes(value),
		start,
		setStart: (value: boolean) => setStart(value),
		isLoading: isComplete && current === undefined,
		isUnsupported: current?.kind === 'unsupported',
		errorMessage: current?.kind === 'failed' ? current.message : undefined,
		preflight,
		summary: preflight
			? transferSummary({
					mode,
					projectName: preflight.projectName || projectName,
					environmentName: targetName,
					name: request.name
				})
			: undefined,
		volumes: includeVolumes ? (preflight?.volumes ?? []) : [],
		volumeDataSkipped: !includeVolumes && (preflight?.volumes.length ?? 0) > 0,
		checks,
		creatingResource,
		createResource: (resource: ProjectTransferResource) => void create(resource),
		isSubmitting,
		canSubmit,
		submitTitle: mode === 'move' ? 'Move' : 'Copy',
		submit: () => void submit(),
		cancel: dismiss
	};
}

export type ProjectTransferModel = ReturnType<typeof useProjectTransfer>;
