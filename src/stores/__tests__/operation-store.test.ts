import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import type { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';

import {
	createOperationStore,
	displayStreamEventText,
	streamOperationEvents,
	type OperationStoreDeps
} from '../operation-store-core';

type RecordedCall =
	| { kind: 'activityToast'; id: string; title: string; progress?: number; hasTap: boolean }
	| { kind: 'finishToast'; id: string; title: string; state: 'success' | 'failure' | 'cancelled' }
	| { kind: 'dismissToast'; id: string }
	| { kind: 'infoToast'; title: string; actionTitle?: string }
	| { kind: 'errorToast'; title: string; actionTitle?: string }
	| { kind: 'liveStart'; id: string; title: string; phase: string }
	| { kind: 'liveUpdate'; id: string; phase: string; progress?: number }
	| { kind: 'liveFinish'; id: string; outcome: 'success' | 'failure' | 'cancelled' }
	| { kind: 'haptic'; haptic: 'success' | 'warning' }
	| { kind: 'openDefaultSheet' };

function makeHarness(overrides: Partial<OperationStoreDeps> = {}) {
	let generation = 1;
	let hasClient = true;
	const calls: RecordedCall[] = [];
	let lastActivityTap: (() => void) | undefined;
	let lastToastAction: (() => boolean) | undefined;

	const deps: OperationStoreDeps = {
		hasClient: () => hasClient,
		clientGeneration: () => generation,
		openDefaultSheet: () => calls.push({ kind: 'openDefaultSheet' }),
		showActivityToast: (id, title, progress, tapAction) => {
			lastActivityTap = tapAction;
			calls.push({ kind: 'activityToast', id, title, progress, hasTap: tapAction !== undefined });
		},
		finishActivityToast: (id, title, state) =>
			calls.push({ kind: 'finishToast', id, title, state }),
		dismissActivityToast: (id) => calls.push({ kind: 'dismissToast', id }),
		showInfoToast: (title, action) => {
			lastToastAction = action?.onPress;
			calls.push({ kind: 'infoToast', title, actionTitle: action?.title });
		},
		showErrorToast: (title, action) => {
			lastToastAction = action?.onPress;
			calls.push({ kind: 'errorToast', title, actionTitle: action?.title });
		},
		startLiveActivity: (id, meta, state) =>
			calls.push({ kind: 'liveStart', id, title: meta.title, phase: state.phase }),
		updateLiveActivity: (id, state) =>
			calls.push({ kind: 'liveUpdate', id, phase: state.phase, progress: state.progress }),
		finishLiveActivity: (id, outcome) => calls.push({ kind: 'liveFinish', id, outcome }),
		notifyHaptic: (haptic) => calls.push({ kind: 'haptic', haptic }),
		flushDelayMs: 0,
		successLingerMs: 50,
		failureLingerMs: 100,
		...overrides
	};

	const store = createOperationStore(deps);
	return {
		store,
		calls,
		tapActivityToast: () => lastActivityTap?.(),
		tapToastAction: () => lastToastAction?.(),
		setGeneration: (next: number) => {
			generation = next;
		},
		setHasClient: (next: boolean) => {
			hasClient = next;
		}
	};
}

function deferred<T = void>() {
	let resolve!: (value: T | PromiseLike<T>) => void;
	let reject!: (reason?: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

async function flushMicrotasks(rounds = 30) {
	for (let i = 0; i < rounds; i++) await Promise.resolve();
}

async function* eventsFrom(events: OperationStreamEvent[]): AsyncGenerator<OperationStreamEvent> {
	for (const event of events) yield event;
}

describe('operation-store-core', () => {
	it('prevents duplicate starts for the same running operation and offers a View action', async () => {
		const harness = makeHarness();
		const gate = deferred();
		let runs = 0;
		let sheetOpened = 0;

		const startedFirst = harness.store.getState().start({
			kind: 'imagePull',
			dedupeKey: 'image-pull:1:nginx:latest',
			envID: '1',
			targetID: 'nginx:latest',
			targetName: 'nginx:latest',
			environmentName: 'prod',
			title: 'Pull nginx:latest',
			systemImage: 'arrow.down',
			presentSheet: () => {
				sheetOpened += 1;
			},
			presentImmediately: false,
			run: async () => {
				runs += 1;
				await gate.promise;
			}
		});

		assert.equal(startedFirst, true);
		assert.equal(harness.store.getState().isRunningKey('image-pull:1:nginx:latest'), true);
		assert.equal(runs, 1);

		const startedDuplicate = harness.store.getState().start({
			kind: 'imagePull',
			dedupeKey: 'image-pull:1:nginx:latest',
			envID: '1',
			targetID: 'nginx:latest',
			targetName: 'nginx:latest',
			environmentName: 'prod',
			title: 'Pull nginx:latest',
			systemImage: 'arrow.down',
			run: async () => {
				runs += 1;
			}
		});

		assert.equal(startedDuplicate, false);
		assert.equal(runs, 1);
		const info = harness.calls.find((call) => call.kind === 'infoToast');
		assert.deepEqual(info, {
			kind: 'infoToast',
			title: 'Pull nginx:latest is already running',
			actionTitle: 'View'
		});
		assert.equal(harness.tapToastAction(), true);
		assert.equal(sheetOpened, 1);

		gate.resolve();
		await flushMicrotasks();
		assert.equal(harness.store.getState().operation?.status.kind, 'success');
	});

	it('shows a tappable progress toast when hidden and dismisses it when the sheet opens', async () => {
		const harness = makeHarness();
		const gate = deferred();
		let opened = 0;

		harness.store.getState().start({
			kind: 'imageBuild',
			dedupeKey: 'image-build:1:/builds/app:app:latest',
			envID: '1',
			targetID: '/builds/app',
			targetName: 'app:latest',
			environmentName: 'prod',
			title: 'Build app:latest',
			systemImage: 'hammer.fill',
			presentSheet: () => {
				opened += 1;
			},
			presentImmediately: true,
			run: async (ctx) => {
				ctx.setPhase('Step 1/2');
				ctx.setProgress(0.5);
				ctx.flush();
				await gate.promise;
			}
		});

		assert.equal(opened, 1);
		harness.store.getState().setSheetPresented(true);
		const opID = harness.store.getState().operation!.id;
		assert.ok(harness.calls.some((c) => c.kind === 'dismissToast' && c.id === opID));

		harness.store.getState().setSheetPresented(false);
		const toast = [...harness.calls].reverse().find((c) => c.kind === 'activityToast');
		assert.deepEqual(toast, {
			kind: 'activityToast',
			id: opID,
			title: 'Build app:latest',
			progress: 0.5,
			hasTap: true
		});

		harness.tapActivityToast();
		assert.equal(opened, 2);

		gate.resolve();
		await flushMicrotasks();
	});

	it('surfaces failures with error message and supports Retry to succeed on a second attempt', async () => {
		const harness = makeHarness();
		let attempt = 0;
		let succeeded = 0;
		let failed = 0;
		let opened = 0;

		harness.store.getState().start({
			kind: 'containerUpdate',
			dedupeKey: 'container-update:1:c1,c2',
			envID: '1',
			targetID: 'c1',
			targetName: '2 containers',
			environmentName: 'prod',
			title: 'Update 2 containers',
			systemImage: 'arrow.up.circle.fill',
			presentation: 'status',
			presentSheet: () => {
				opened += 1;
			},
			presentImmediately: false,
			run: async (ctx) => {
				attempt += 1;
				ctx.setProgress(0.5);
				ctx.setStatusDetail('Updating web…');
				ctx.append('Updating web…');
				if (attempt === 1) throw new Error('registry timeout');
				ctx.setProgress(1);
				ctx.setStatusDetail('Updated 2 containers');
				ctx.append('Updated 2 containers');
			},
			onSuccess: () => {
				succeeded += 1;
			},
			onFailure: () => {
				failed += 1;
			}
		});

		await flushMicrotasks();
		const failedOp = harness.store.getState().operation;
		assert.equal(failedOp?.status.kind, 'failure');
		if (failedOp?.status.kind === 'failure') {
			assert.equal(failedOp.status.message, 'registry timeout');
		}
		assert.equal(failed, 1);
		assert.equal(succeeded, 0);
		assert.equal(harness.store.getState().canRetry(), true);
		const errToast = harness.calls.find((c) => c.kind === 'errorToast');
		assert.deepEqual(errToast, {
			kind: 'errorToast',
			title: 'Update 2 containers failed: registry timeout',
			actionTitle: 'View'
		});

		harness.tapToastAction();
		assert.equal(opened, 1);
		harness.store.getState().setSheetPresented(true);

		const retried = harness.store.getState().retry();
		assert.equal(retried, true);
		await flushMicrotasks();

		const finalOp = harness.store.getState().operation;
		assert.equal(attempt, 2);
		assert.equal(succeeded, 1);
		assert.equal(finalOp?.status.kind, 'success');
		assert.equal(finalOp?.statusDetail, 'Updated 2 containers');
		assert.equal(harness.store.getState().isSheetPresented, true);
	});

	it('tracks pull layer progress and build steps from OperationStreamEvent streams', async () => {
		const harness = makeHarness();

		harness.store.getState().start({
			kind: 'imagePull',
			dedupeKey: 'image-pull:1:alpine:3',
			envID: '1',
			targetID: 'alpine:3',
			targetName: 'alpine:3',
			environmentName: 'prod',
			title: 'Pull alpine:3',
			systemImage: 'arrow.down',
			run: async (ctx) => {
				await streamOperationEvents(
					eventsFrom([
						{ id: 'abc', status: 'Pulling fs layer' },
						{ id: 'abc', status: 'Downloading', progressDetail: { current: 50, total: 100 } },
						{ id: 'abc', status: 'Download complete' },
						{ id: 'abc', status: 'Extracting', progressDetail: { current: 100, total: 100 } },
						{ id: 'abc', status: 'Pull complete' },
						{ status: 'Status: Downloaded newer image for alpine:3' }
					]),
					ctx,
					{ trackPullLayers: true }
				);
			}
		});

		await flushMicrotasks();
		const pullOp = harness.store.getState().operation;
		assert.equal(pullOp?.status.kind, 'success');
		assert.equal(pullOp?.progressFraction, 1);
		assert.equal(pullOp?.lines.length, 6);
		harness.store.getState().acknowledge();

		harness.store.getState().start({
			kind: 'imageBuild',
			dedupeKey: 'image-build:1:/builds/api:api:1',
			envID: '1',
			targetID: '/builds/api',
			targetName: 'api:1',
			environmentName: 'prod',
			title: 'Build api:1',
			systemImage: 'hammer.fill',
			run: async (ctx) => {
				await streamOperationEvents(
					eventsFrom([
						{ stream: '#5 [1/4] FROM node:22' },
						{ stream: '#6 [3/4] RUN pnpm build' },
						{ error: 'Dockerfile syntax error' }
					]),
					ctx,
					{ trackBuildSteps: true }
				);
			}
		});

		await flushMicrotasks();
		const buildOp = harness.store.getState().operation;
		assert.equal(buildOp?.status.kind, 'failure');
		if (buildOp?.status.kind === 'failure') {
			assert.equal(buildOp.status.message, 'Dockerfile syntax error');
		}
		assert.equal(buildOp?.progressFraction, 0.5);
		assert.equal(
			buildOp?.lines.filter((line) => line.text === 'Dockerfile syntax error').length,
			1
		);
	});

	it('aborts running operations on cancel and abandon, and auto-clears finished operations when hidden', async () => {
		vi.useFakeTimers();
		try {
			const harness = makeHarness({ successLingerMs: 1000, failureLingerMs: 2000 });
			let aborted = false;

			harness.store.getState().start({
				kind: 'updaterRun',
				dedupeKey: 'updater-run:1',
				envID: '1',
				targetID: '1',
				targetName: 'prod',
				environmentName: 'prod',
				title: 'Update prod',
				systemImage: 'arrow.triangle.2.circlepath',
				presentation: 'status',
				run: async (ctx) => {
					await new Promise<void>((_, reject) => {
						ctx.signal.addEventListener('abort', () => {
							aborted = true;
							reject(new Error('aborted'));
						});
					});
				}
			});

			harness.store.getState().cancel();
			await flushMicrotasks();
			assert.equal(aborted, true);
			const cancelledOp = harness.store.getState().operation;
			assert.equal(cancelledOp?.status.kind, 'failure');
			if (cancelledOp?.status.kind === 'failure') {
				assert.equal(cancelledOp.status.message, 'Cancelled');
			}

			vi.advanceTimersByTime(1500);
			assert.notEqual(harness.store.getState().operation, undefined);
			vi.advanceTimersByTime(600);
			assert.equal(harness.store.getState().operation, undefined);

			let abandonAborted = false;
			harness.store.getState().start({
				kind: 'projectDeployment',
				projectKind: 'up',
				dedupeKey: 'project:1:p1:up',
				envID: '1',
				targetID: 'p1',
				targetName: 'shop',
				environmentName: 'prod',
				title: 'Deploy shop',
				systemImage: 'shippingbox.fill',
				run: async (ctx) => {
					await new Promise<void>((resolve) => {
						ctx.signal.addEventListener('abort', () => {
							abandonAborted = true;
							resolve();
						});
					});
				}
			});
			harness.store.getState().abandon();
			assert.equal(abandonAborted, true);
			assert.equal(harness.store.getState().operation, undefined);
		} finally {
			vi.useRealTimers();
		}
	});

	it('formats stream event text consistently', () => {
		assert.equal(displayStreamEventText({ log: 'hello' }), 'hello');
		assert.equal(displayStreamEventText({ error: ' boom ' }), 'boom');
		assert.equal(
			displayStreamEventText({ stream: 'Step 1/2 : FROM alpine' }),
			'Step 1/2 : FROM alpine'
		);
		assert.equal(
			displayStreamEventText({ id: 'abc', status: 'Downloading', progress: '10/20' }),
			'abc: Downloading 10/20'
		);
		assert.equal(displayStreamEventText({}), undefined);
	});
});
