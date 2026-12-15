import { useCallback, useEffect, useEffectEvent, useState } from 'react';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UpdaterResult, UpdaterStatus } from '@/sdk/models/updater/Updater';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { useOperationSheet } from '@/stores/operation-sheet';
import { useOperationStore } from '@/stores/operation-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

import {
	makeEnvironmentUpdateSceneModel,
	type EnvironmentUpdateSceneModel
} from '@/features/environments/environment-update-scene.types';

import { loadBoundedUpdaterStatus, runBoundedUpdater, updaterDurationText } from './updates-logic';

export type UpdaterRunPhase =
	| { kind: 'starting' }
	| { kind: 'running' }
	| { kind: 'completed'; result: UpdaterResult }
	| { kind: 'failed'; message: string };

const sleep = (ms: number, signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		if (signal.aborted) {
			resolve();
			return;
		}
		const onAbort = () => {
			clearTimeout(timer);
			resolve();
		};
		const timer = setTimeout(() => {
			signal.removeEventListener('abort', onAbort);
			resolve();
		}, ms);
		signal.addEventListener('abort', onAbort, { once: true });
	});

function plural(count: number, noun: string) {
	return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function runningSubtitle(status: UpdaterStatus | undefined): string {
	if (!status) return 'Checking for available updates';
	const parts: string[] = [];
	if (status.updatingContainers > 0) parts.push(plural(status.updatingContainers, 'container'));
	if (status.updatingProjects > 0) parts.push(plural(status.updatingProjects, 'project'));
	return parts.length === 0 ? 'Checking for available updates' : `${parts.join(' · ')} in progress`;
}

export function completionSubtitle(result: UpdaterResult): string {
	const parts = [`${result.updated} updated`];
	if (result.failed > 0) parts.push(`${result.failed} failed`);
	if (result.skipped > 0) parts.push(`${result.skipped} skipped`);
	parts.push(`in ${updaterDurationText(result.duration)}`);
	return parts.join(' · ');
}

export function sceneModel(
	phase: UpdaterRunPhase,
	liveStatus: UpdaterStatus | undefined
): EnvironmentUpdateSceneModel {
	switch (phase.kind) {
		case 'starting':
			return makeEnvironmentUpdateSceneModel({
				kind: 'starting',
				title: 'Starting the updater',
				subtitle: 'Contacting the selected agent'
			});
		case 'running':
			return makeEnvironmentUpdateSceneModel({
				kind: 'updating',
				title: 'Updating containers',
				subtitle: runningSubtitle(liveStatus)
			});
		case 'completed':
			return makeEnvironmentUpdateSceneModel({
				kind: phase.result.failed === 0 ? 'completed' : 'warning',
				title: phase.result.failed === 0 ? 'Updater complete' : 'Finished with issues',
				subtitle: completionSubtitle(phase.result)
			});
		case 'failed':
			return makeEnvironmentUpdateSceneModel({
				kind: 'failed',
				title: phase.message === 'Cancelled' ? 'Updater cancelled' : 'Updater failed',
				subtitle: phase.message
			});
	}
}

async function refreshImageUpdateCount(environmentID: EnvironmentID, client: ArcaneClient) {
	await useImageUpdateCountStore
		.getState()
		.refreshCount(environmentID, client, useClientManager.getState().currentUser?.id);
}

export function startUpdaterRun(
	environmentID: EnvironmentID,
	environmentName: string,
	presentSheet?: () => void
): boolean {
	const baseClient = useClientManager.getState().client;
	if (!baseClient) return false;
	const label = environmentName.trim();
	const title = label !== '' ? `Update ${label}` : 'Run Updater';
	const reopenLabel = label !== '' ? `Run Updater · ${label}` : 'Run Updater';
	return useOperationStore.getState().start({
		kind: 'updaterRun',
		dedupeKey: `updater-run:${environmentID}`,
		envID: environmentID,
		targetID: environmentID,
		targetName: label || environmentID,
		environmentName: label || environmentID,
		title,
		reopenLabel,
		systemImage: 'arrow.triangle.2.circlepath',
		initialPhase: 'Starting',
		presentation: 'status',
		presentSheet,
		presentImmediately: false,
		run: async (ctx) => {
			const activeClient = useClientManager.getState().client;
			if (!activeClient) throw new Error('Not connected');
			const poll = new AbortController();
			const abortPoll = () => poll.abort();
			ctx.signal.addEventListener('abort', abortPoll, { once: true });
			ctx.setStatusDetail('Contacting the selected agent');
			ctx.append('Starting updater…', false);

			const pollLoop = async () => {
				let lastSubtitle = '';
				await sleep(400, poll.signal);
				if (poll.signal.aborted || !ctx.isActive()) return;
				ctx.setPhase('Checking for available updates');
				ctx.setStatusDetail('Checking for available updates');
				while (!poll.signal.aborted && ctx.isActive()) {
					try {
						const status = await loadBoundedUpdaterStatus(activeClient, environmentID, poll.signal);
						if (poll.signal.aborted || !ctx.isActive()) return;
						const subtitle = runningSubtitle(status);
						ctx.setUpdater({ liveStatus: status });
						ctx.setPhase(subtitle);
						ctx.setStatusDetail(subtitle);
						if (subtitle !== lastSubtitle) {
							lastSubtitle = subtitle;
							ctx.append(subtitle, false);
						}
					} catch {}
					await sleep(1500, poll.signal);
				}
			};
			void pollLoop();

			try {
				const result = await runBoundedUpdater(activeClient, environmentID, ctx.signal);
				poll.abort();
				if (ctx.signal.aborted || !ctx.isActive()) return;
				const summary = completionSubtitle(result);
				ctx.setUpdater({ result });
				ctx.setStatusDetail(summary);
				ctx.append(summary, result.failed > 0);
				for (const item of result.items) {
					const name = item.resourceName ?? item.resourceId;
					if (item.error) ctx.append(`${name}: ${item.error}`, true);
					else ctx.append(`${name}: ${item.status}`, false);
				}
				await refreshImageUpdateCount(environmentID, activeClient);
				useResourceMutationStore.getState().markChanged('images', environmentID);
				useResourceMutationStore.getState().markChanged('containers', environmentID);
				useResourceMutationStore.getState().markChanged('projects', environmentID);
			} finally {
				poll.abort();
				ctx.signal.removeEventListener('abort', abortPoll);
			}
		}
	});
}

function environmentNameFor(environmentID: EnvironmentID): string {
	return (
		useEnvironmentsStore.getState().displayName(environmentID) ??
		useClientManager.getState().activeEnvironmentName
	);
}

export function useUpdaterRun(
	environmentID: EnvironmentID,
	options: { managePresentation?: boolean } = {}
) {
	const managePresentation = options.managePresentation ?? true;
	const openOperationSheet = useOperationSheet();
	const operation = useOperationStore((s) =>
		s.operation?.kind === 'updaterRun' && s.operation.envID === environmentID
			? s.operation
			: undefined
	);
	const [launchError, setLaunchError] = useState<string>();

	const hasMatchingOperation = operation !== undefined;
	useEffect(() => {
		if (!managePresentation || !hasMatchingOperation) return undefined;
		useOperationStore.getState().setSheetPresented(true);
		return () => useOperationStore.getState().setSheetPresented(false);
	}, [managePresentation, hasMatchingOperation]);

	const ensureStarted = useEffectEvent(() => {
		const current = useOperationStore.getState().operation;
		if (!managePresentation) {
			setLaunchError(undefined);
			return;
		}
		if (
			current?.kind === 'updaterRun' &&
			current.envID === environmentID &&
			current.status.kind === 'running'
		) {
			setLaunchError(undefined);
			return;
		}
		if (!useClientManager.getState().client) {
			setLaunchError('Not connected');
			return;
		}
		const started = startUpdaterRun(
			environmentID,
			environmentNameFor(environmentID),
			openOperationSheet
		);
		setLaunchError(started ? undefined : 'Another operation is already running.');
	});

	useEffect(() => {
		ensureStarted();
	}, [environmentID]);

	const liveStatus = operation?.updater?.liveStatus;
	const phase: UpdaterRunPhase = (() => {
		if (launchError !== undefined) return { kind: 'failed', message: launchError };
		if (!operation) return { kind: 'starting' };
		if (operation.status.kind === 'failure')
			return { kind: 'failed', message: operation.status.message };
		if (operation.status.kind === 'success' && operation.updater?.result)
			return { kind: 'completed', result: operation.updater.result };
		if (operation.currentPhase === 'Starting' && liveStatus === undefined)
			return { kind: 'starting' };
		return { kind: 'running' };
	})();

	const isRunning = phase.kind === 'starting' || phase.kind === 'running';

	const retry = useCallback(() => {
		setLaunchError(undefined);
		const current = useOperationStore.getState().operation;
		if (
			current?.kind === 'updaterRun' &&
			current.envID === environmentID &&
			current.status.kind === 'failure'
		) {
			useOperationStore.getState().retry();
			return;
		}
		if (!useClientManager.getState().client) {
			setLaunchError('Not connected');
			return;
		}
		const started = startUpdaterRun(
			environmentID,
			environmentNameFor(environmentID),
			openOperationSheet
		);
		if (!started) setLaunchError('Another operation is already running.');
	}, [environmentID, openOperationSheet]);

	const cancel = useCallback(() => {
		const current = useOperationStore.getState().operation;
		if (current?.kind === 'updaterRun' && current.envID === environmentID)
			useOperationStore.getState().cancel();
	}, [environmentID]);

	const acknowledge = useCallback(() => {
		const current = useOperationStore.getState().operation;
		if (
			current?.kind === 'updaterRun' &&
			current.envID === environmentID &&
			current.status.kind !== 'running'
		)
			useOperationStore.getState().acknowledge();
	}, [environmentID]);

	const doneTitle = isRunning ? 'Hide' : 'Done';

	return {
		phase,
		liveStatus,
		isRunning,
		retry,
		cancel,
		acknowledge,
		doneTitle,
		scene: sceneModel(phase, liveStatus)
	};
}
