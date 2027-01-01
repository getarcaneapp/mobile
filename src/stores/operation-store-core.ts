import { createStore, type StoreApi } from 'zustand/vanilla';

import { stripAnsi } from '@/core/ansi-text';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import {
	boundedText,
	nonnegative,
	RemoteDataLimits,
	saturatingAdd
} from '@/core/networking/remote-data-limits';
import { buildStepProgress, createPullProgress } from '@/core/operation-progress';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UpdaterResult, UpdaterStatus } from '@/sdk/models/updater/Updater';
import type { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';
import type { DeploymentOperation, InstallStreamLine } from '@/ui/components/install-stream.types';

export type OperationKind =
	| 'projectDeployment'
	| 'imagePull'
	| 'imageBuild'
	| 'containerUpdate'
	| 'containerRedeploy'
	| 'updaterRun';

export type ProjectDeploymentSubKind = 'up' | 'redeploy' | 'pull' | 'build';

export type UpdaterOperationData = {
	liveStatus?: UpdaterStatus;
	result?: UpdaterResult;
};

export type TrackedOperation = DeploymentOperation & {
	kind: OperationKind;
	dedupeKey: string;
	envID: EnvironmentID;
	targetID: string;
	targetName: string;
	environmentName: string;
	reopenLabel: string;
	seenPhases: string[];
	projectKind?: ProjectDeploymentSubKind;
	updater?: UpdaterOperationData;
};

export type OperationRunContext = {
	signal: AbortSignal;
	isActive: () => boolean;
	append: (text: string, isError?: boolean) => void;
	appendStreamed: (text: string, isError?: boolean) => void;
	setPhase: (phase: string) => void;
	setProgress: (fraction: number | undefined) => void;
	setStatusDetail: (detail: string | undefined) => void;
	setToastTitle: (title: string | undefined) => void;
	setUpdater: (updater: UpdaterOperationData) => void;
	flush: () => void;
};

export type StartOperationConfig = {
	kind: OperationKind;
	dedupeKey: string;
	envID: EnvironmentID;
	targetID: string;
	targetName: string;
	environmentName: string;
	title: string;
	reopenLabel?: string;
	systemImage: string;
	initialPhase?: string;
	presentation?: 'stream' | 'status';
	projectKind?: ProjectDeploymentSubKind;
	busyMessage?: string;
	presentSheet?: () => void;
	presentImmediately?: boolean;
	run: (ctx: OperationRunContext) => Promise<void>;
	onSuccess?: () => Promise<void> | void;
	onFailure?: () => Promise<void> | void;
};

export type OperationState = {
	operation?: TrackedOperation;
	isSheetPresented: boolean;
	isRunning: () => boolean;
	isRunningKey: (dedupeKey: string) => boolean;
	canRetry: () => boolean;
	start: (config: StartOperationConfig) => boolean;
	retry: () => boolean;
	cancel: () => void;
	abandon: () => void;
	acknowledge: () => void;
	setSheetPresented: (presented: boolean) => void;
};

export type OperationStoreDeps = {
	hasClient: () => boolean;
	clientGeneration: () => number;
	openDefaultSheet: () => void;
	showActivityToast: (id: string, title: string, progress?: number, tapAction?: () => void) => void;
	finishActivityToast: (
		id: string,
		title: string,
		state: 'success' | 'failure' | 'cancelled'
	) => void;
	dismissActivityToast: (id: string) => void;
	showInfoToast: (title: string, action?: { title: string; onPress: () => boolean }) => void;
	showErrorToast: (title: string, action?: { title: string; onPress: () => boolean }) => void;
	startLiveActivity: (
		id: string,
		meta: { title: string; symbolName: string; environmentName: string },
		state: { phase: string }
	) => void;
	updateLiveActivity: (id: string, state: { phase: string; progress?: number }) => void;
	finishLiveActivity: (
		id: string,
		outcome: 'success' | 'failure' | 'cancelled',
		progress?: number
	) => void;
	notifyHaptic: (kind: 'success' | 'warning') => void;
	flushDelayMs?: number;
	successLingerMs?: number;
	failureLingerMs?: number;
};

const maxLines = 2000;
const lineTrim = 200;
const maxPhases = 100;
const maxPullLayers = 2_000;
const defaultFlushDelayMs = 100;
const defaultSuccessLingerMs = 4_000;
const defaultFailureLingerMs = 10_000;
const layerDoneStatuses = new Set(['Pull complete', 'Already exists', 'Download complete']);

export function displayStreamEventText(event: OperationStreamEvent): string | undefined {
	if (event.log !== undefined) return event.log;
	const error = event.error?.trim();
	if (error) return error;
	if (event.stream !== undefined) return event.stream;
	let output = '';
	if (event.id) output = `${boundedText(event.id, 512)}:`;
	if (event.status) output += `${output === '' ? '' : ' '}${boundedText(event.status, 2_048)}`;
	if (event.progress) output += `${output === '' ? '' : ' '}${boundedText(event.progress, 2_048)}`;
	return output === '' ? undefined : output;
}

export async function streamOperationEvents(
	stream: AsyncIterable<OperationStreamEvent>,
	ctx: OperationRunContext,
	options: {
		trackBuildSteps?: boolean;
		trackPullLayers?: boolean;
		onEvent?: (event: OperationStreamEvent) => void;
	} = {}
): Promise<void> {
	const pullTracker = options.trackPullLayers ? createPullProgress() : undefined;
	const rawLayers = new Map<string, { current: number; total: number }>();
	let rawCurrent = 0;
	let rawTotal = 0;
	let bestRawFraction = 0;
	let buildStepSeen = false;

	const setRawLayer = (layerID: string, layer: { current: number; total: number }) => {
		const previous = rawLayers.get(layerID);
		if (previous) {
			rawCurrent -= previous.current;
			rawTotal -= previous.total;
		}
		rawLayers.set(layerID, layer);
		rawCurrent = saturatingAdd(rawCurrent, layer.current);
		rawTotal = saturatingAdd(rawTotal, layer.total);
	};

	const applyRawProgress = (event: OperationStreamEvent) => {
		if (!event.id) return;
		const layerID = boundedText(event.id, 512);
		const detail = event.progressDetail;
		if (detail?.total !== undefined && detail.total > 0) {
			if (!rawLayers.has(layerID) && rawLayers.size >= maxPullLayers) return;
			const total = nonnegative(detail.total);
			setRawLayer(layerID, {
				current: Math.min(nonnegative(detail.current ?? 0), total),
				total
			});
		} else if (event.status && layerDoneStatuses.has(event.status)) {
			const known = rawLayers.get(layerID);
			if (known) setRawLayer(layerID, { current: known.total, total: known.total });
		}
		if (rawTotal <= 0) return;
		const fraction = Math.min(Math.max(rawCurrent, 0) / rawTotal, 1);
		if (fraction > bestRawFraction) {
			bestRawFraction = fraction;
			ctx.setProgress(fraction);
		}
	};

	for await (const event of stream) {
		if (!ctx.isActive()) return;
		options.onEvent?.(event);
		const errorText = event.error?.trim() ?? '';
		const isError = errorText !== '';
		const display = displayStreamEventText(event);
		if (display !== undefined) ctx.appendStreamed(display, isError);
		if (isError) throw new Error(errorText);
		if (pullTracker) {
			const update = pullTracker.apply(event);
			ctx.setPhase(update.phase);
			if (update.progress !== undefined) ctx.setProgress(update.progress);
			continue;
		}
		if (options.trackBuildSteps) {
			const step = buildStepProgress(event);
			if (step) {
				buildStepSeen = true;
				ctx.setPhase(step.phase);
				ctx.setProgress(step.progress);
				continue;
			}
		}
		const phase = (event.phase ?? event.status)?.trim();
		if (phase) ctx.setPhase(phase);
		if (!buildStepSeen) applyRawProgress(event);
	}
}

export function createOperationStore(deps: OperationStoreDeps): StoreApi<OperationState> {
	const flushDelayMs = deps.flushDelayMs ?? defaultFlushDelayMs;
	const successLingerMs = deps.successLingerMs ?? defaultSuccessLingerMs;
	const failureLingerMs = deps.failureLingerMs ?? defaultFailureLingerMs;

	let counter = 0;
	let lineCounter = 0;
	let abort: AbortController | undefined;
	let userCancelRequested = false;
	let autoClear: ReturnType<typeof setTimeout> | undefined;
	let flushTimer: ReturnType<typeof setTimeout> | undefined;
	let pendingLines: InstallStreamLine[] = [];
	let pendingProgress: Partial<
		Pick<TrackedOperation, 'currentPhase' | 'seenPhases' | 'progressFraction' | 'statusDetail'>
	> = {};
	let activePresentSheet: (() => void) | undefined;
	let activeToastTitle: string | undefined;
	let lastConfig: StartOperationConfig | undefined;

	return createStore<OperationState>((set, get) => {
		const clearAutoClear = () => {
			if (autoClear) clearTimeout(autoClear);
			autoClear = undefined;
		};

		const openSheet = () => {
			if (activePresentSheet) activePresentSheet();
			else deps.openDefaultSheet();
		};

		const patch = (update: Partial<TrackedOperation>) => {
			const operation = get().operation;
			if (!operation) return;
			const next = { ...operation, ...update };
			set({ operation: next });
			if (next.status.kind === 'running') {
				deps.updateLiveActivity(next.id, {
					phase: next.currentPhase ?? 'Working',
					progress: next.progressFraction
				});
			}
		};

		const trim = (lines: InstallStreamLine[]) => {
			if (lines.length <= maxLines) return lines;
			return lines.slice(Math.max(lineTrim, lines.length - maxLines));
		};

		const reportProgress = () => {
			const operation = get().operation;
			if (!operation || get().isSheetPresented || operation.status.kind !== 'running') return;
			deps.showActivityToast(
				operation.id,
				activeToastTitle ?? operation.title,
				operation.progressFraction,
				openSheet
			);
		};

		const flush = () => {
			if (flushTimer) clearTimeout(flushTimer);
			flushTimer = undefined;
			const operation = get().operation;
			const progress = pendingProgress;
			pendingProgress = {};
			if (!operation) {
				pendingLines = [];
				return;
			}
			const hasProgress = Object.keys(progress).length > 0;
			if (pendingLines.length === 0 && !hasProgress) return;
			const lines =
				pendingLines.length === 0 ? operation.lines : trim([...operation.lines, ...pendingLines]);
			pendingLines = [];
			patch({ ...progress, lines });
			if (hasProgress) reportProgress();
		};

		const scheduleFlush = () => {
			if (!flushTimer) flushTimer = setTimeout(flush, flushDelayMs);
		};

		const staged = () => {
			const operation = get().operation;
			return operation ? { ...operation, ...pendingProgress } : undefined;
		};

		const append = (text: string, isError = false) => {
			flush();
			const operation = get().operation;
			if (!operation) return;
			const bounded = stripAnsi(boundedText(text, RemoteDataLimits.maximumStreamLineBytes));
			patch({
				lines: trim([...operation.lines, { id: `l${++lineCounter}`, text: bounded, isError }])
			});
		};

		const appendStreamed = (text: string, isError = false) => {
			pendingLines.push({
				id: `l${++lineCounter}`,
				text: stripAnsi(boundedText(text, RemoteDataLimits.maximumStreamLineBytes)),
				isError
			});
			scheduleFlush();
		};

		const updatePhase = (phase: string) => {
			const operation = staged();
			if (!operation) return;
			const bounded = boundedText(phase, 512);
			if (bounded === operation.currentPhase) return;
			const seenPhases =
				operation.seenPhases.length < maxPhases && !operation.seenPhases.includes(bounded)
					? [...operation.seenPhases, bounded]
					: operation.seenPhases;
			pendingProgress = { ...pendingProgress, currentPhase: bounded, seenPhases };
			scheduleFlush();
		};

		const updateProgressFraction = (fraction: number | undefined) => {
			const normalized =
				fraction === undefined || !Number.isFinite(fraction)
					? undefined
					: Math.min(Math.max(fraction, 0), 1);
			if (staged()?.progressFraction === normalized) return;
			pendingProgress = { ...pendingProgress, progressFraction: normalized };
			scheduleFlush();
		};

		const updateStatusDetail = (detail: string | undefined) => {
			const bounded = detail === undefined ? undefined : boundedText(detail, 512);
			if (staged()?.statusDetail === bounded) return;
			pendingProgress = { ...pendingProgress, statusDetail: bounded };
			scheduleFlush();
		};

		const scheduleAutoClear = (id: string, delayMs: number) => {
			clearAutoClear();
			autoClear = setTimeout(() => {
				if (get().operation?.id === id && !get().isSheetPresented) get().acknowledge();
			}, delayMs);
		};

		const markFailed = (message: string) => {
			const operation = get().operation;
			if (!operation) return;
			const lastLine = operation.lines[operation.lines.length - 1];
			if (!lastLine || lastLine.text !== message || !lastLine.isError) append(message, true);
			const cancelled = message === 'Cancelled';
			patch({
				status: { kind: 'failure', message },
				currentPhase: cancelled ? 'Cancelled' : 'Failed'
			});
			deps.notifyHaptic('warning');
			deps.finishLiveActivity(
				operation.id,
				cancelled ? 'cancelled' : 'failure',
				operation.progressFraction
			);
			if (!get().isSheetPresented) {
				deps.finishActivityToast(
					operation.id,
					operation.title,
					cancelled ? 'cancelled' : 'failure'
				);
				deps.showErrorToast(
					cancelled ? `${operation.title} cancelled` : `${operation.title} failed: ${message}`,
					{
						title: 'View',
						onPress: () => {
							if (get().operation) openSheet();
							return true;
						}
					}
				);
				scheduleAutoClear(operation.id, failureLingerMs);
			}
		};

		const start = (config: StartOperationConfig): boolean => {
			const current = get().operation;
			if (current?.status.kind === 'running') {
				const isDuplicate = current.dedupeKey === config.dedupeKey;
				if (!get().isSheetPresented) {
					deps.showInfoToast(
						isDuplicate
							? `${current.title} is already running`
							: (config.busyMessage ?? 'Another operation is running'),
						{
							title: 'View',
							onPress: () => {
								if (get().operation) openSheet();
								return true;
							}
						}
					);
				}
				return false;
			}
			if (!deps.hasClient()) return false;
			const session = deps.clientGeneration();
			clearAutoClear();
			if (flushTimer) clearTimeout(flushTimer);
			flushTimer = undefined;
			userCancelRequested = false;
			pendingLines = [];
			pendingProgress = {};
			activeToastTitle = undefined;
			abort = new AbortController();
			activePresentSheet = config.presentSheet;
			lastConfig = config;

			const operation: TrackedOperation = {
				id: `operation-${++counter}`,
				kind: config.kind,
				dedupeKey: config.dedupeKey,
				envID: config.envID,
				targetID: config.targetID,
				targetName: config.targetName,
				environmentName: config.environmentName,
				reopenLabel: config.reopenLabel ?? `${config.title} · ${config.environmentName}`,
				title: config.title,
				systemImage: config.systemImage,
				status: { kind: 'running' },
				currentPhase: config.initialPhase,
				presentation: config.presentation ?? 'stream',
				projectKind: config.projectKind,
				lines: [],
				seenPhases: []
			};
			set({ operation });
			deps.startLiveActivity(
				operation.id,
				{
					title: operation.title,
					symbolName: operation.systemImage,
					environmentName: config.environmentName
				},
				{ phase: config.initialPhase ?? 'Starting' }
			);
			if (config.presentImmediately && config.presentSheet) config.presentSheet();
			else if (!get().isSheetPresented) reportProgress();

			const runController = abort;
			const isActive = () =>
				get().operation?.id === operation.id &&
				get().operation?.status.kind === 'running' &&
				deps.clientGeneration() === session;

			const ctx: OperationRunContext = {
				signal: runController.signal,
				isActive,
				append: (text, isError) => {
					if (isActive()) append(text, isError);
				},
				appendStreamed: (text, isError) => {
					if (isActive()) appendStreamed(text, isError);
				},
				setPhase: (phase) => {
					if (isActive()) updatePhase(phase);
				},
				setProgress: (fraction) => {
					if (isActive()) updateProgressFraction(fraction);
				},
				setStatusDetail: (detail) => {
					if (isActive()) updateStatusDetail(detail);
				},
				setToastTitle: (title) => {
					if (!isActive()) return;
					activeToastTitle = title;
					reportProgress();
				},
				setUpdater: (updater) => {
					if (!isActive()) return;
					patch({ updater });
				},
				flush
			};

			void (async () => {
				try {
					await config.run(ctx);
					flush();
					if (deps.clientGeneration() !== session) {
						deps.finishLiveActivity(operation.id, 'cancelled');
						deps.finishActivityToast(operation.id, operation.title, 'cancelled');
						if (get().operation?.id === operation.id) set({ operation: undefined });
						return;
					}
					if (get().operation?.id !== operation.id) return;
					if (userCancelRequested) {
						markFailed('Cancelled');
						return;
					}
					await config.onSuccess?.();
					if (deps.clientGeneration() !== session || get().operation?.id !== operation.id) return;
					patch({ status: { kind: 'success' }, currentPhase: 'Complete' });
					deps.notifyHaptic('success');
					deps.finishLiveActivity(operation.id, 'success');
					if (!get().isSheetPresented) {
						deps.finishActivityToast(operation.id, operation.title, 'success');
						scheduleAutoClear(operation.id, successLingerMs);
					}
				} catch (error) {
					flush();
					if (deps.clientGeneration() !== session) {
						deps.finishLiveActivity(operation.id, 'cancelled');
						deps.finishActivityToast(operation.id, operation.title, 'cancelled');
						if (get().operation?.id === operation.id) set({ operation: undefined });
						return;
					}
					if (get().operation?.id !== operation.id || get().operation?.status.kind !== 'running')
						return;
					const cancelled = userCancelRequested || isCancellation(error);
					if (!cancelled) await config.onFailure?.();
					if (get().operation?.id !== operation.id || get().operation?.status.kind !== 'running')
						return;
					markFailed(cancelled ? 'Cancelled' : friendlyErrorMessage(error));
				}
			})();
			return true;
		};

		return {
			operation: undefined,
			isSheetPresented: false,
			isRunning: () => get().operation?.status.kind === 'running',
			isRunningKey: (dedupeKey) =>
				get().operation?.status.kind === 'running' && get().operation?.dedupeKey === dedupeKey,
			canRetry: () => get().operation?.status.kind === 'failure' && lastConfig !== undefined,
			start,

			retry: () => {
				const current = get().operation;
				if (!current || current.status.kind !== 'failure' || !lastConfig) return false;
				return start({ ...lastConfig, presentImmediately: false });
			},

			cancel: () => {
				if (!get().isRunning() || userCancelRequested) return;
				userCancelRequested = true;
				updatePhase('Cancelling');
				flush();
				abort?.abort();
			},

			abandon: () => {
				const operation = get().operation;
				clearAutoClear();
				if (flushTimer) clearTimeout(flushTimer);
				flushTimer = undefined;
				pendingLines = [];
				pendingProgress = {};
				activePresentSheet = undefined;
				activeToastTitle = undefined;
				lastConfig = undefined;
				if (!operation) return;
				set({ operation: undefined, isSheetPresented: false });
				if (operation.status.kind === 'running') {
					abort?.abort();
					deps.finishLiveActivity(operation.id, 'cancelled', operation.progressFraction);
					deps.finishActivityToast(operation.id, operation.title, 'cancelled');
				}
			},

			acknowledge: () => {
				if (get().operation?.status.kind === 'running') return;
				clearAutoClear();
				activePresentSheet = undefined;
				activeToastTitle = undefined;
				lastConfig = undefined;
				set({ operation: undefined, isSheetPresented: false });
			},

			setSheetPresented: (presented) => {
				set({ isSheetPresented: presented });
				const operation = get().operation;
				if (presented) {
					clearAutoClear();
					if (operation) deps.dismissActivityToast(operation.id);
					return;
				}
				if (!operation) return;
				if (operation.status.kind === 'running') reportProgress();
				else
					scheduleAutoClear(
						operation.id,
						operation.status.kind === 'failure' ? failureLingerMs : successLingerMs
					);
			}
		};
	});
}
