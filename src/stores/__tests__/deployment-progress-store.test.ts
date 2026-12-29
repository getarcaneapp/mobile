import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'vite-plus/test';

import { decodeNDJSONLine } from '@/sdk/streaming/NDJSONStream';
import { ArcaneError, CancellationError } from '@/sdk/errors/ArcaneError';
import { ProjectDetails } from '@/sdk/models/project/Project';
import { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';

import {
	beginDeploymentProgress,
	deploymentPlan,
	reportDeploymentFailure,
	resetDeploymentProgress,
	useDeploymentProgressStore
} from '../deployment-progress-store';
import {
	createOperationStore,
	streamOperationEvents,
	type OperationStoreDeps
} from '../operation-store-core';

const runtime = (services: unknown[], extra: Record<string, unknown> = {}) =>
	ProjectDetails.decode({
		id: 'p1',
		name: 'web-stack',
		path: '/projects/web-stack',
		status: 'stopped',
		serviceCount: services.length,
		runningCount: 0,
		isArchived: false,
		createdAt: '',
		updatedAt: '',
		runtimeServices: services,
		...extra
	});

const plan = deploymentPlan(
	runtime([
		{
			name: 'db',
			image: 'postgres:17',
			status: 'stopped',
			serviceConfig: { image: 'postgres:17' }
		},
		{
			name: 'web',
			image: 'nginx:alpine',
			status: 'stopped',
			serviceConfig: { image: 'nginx:alpine' }
		}
	])
);

const wireLines = [
	'{"type":"activity","activityId":"7c1f"}',
	'{"log":"alpine: Pulling from library/nginx"}',
	'{"log":"fe837e6077ba: Pulling fs layer"}',
	'{"log":"b90627b8f429: Pulling fs layer"}',
	'{"log":"fe837e6077ba: Download complete"}',
	'{"log":"fe837e6077ba: Pull complete"}',
	'{"log":"b90627b8f429: Download complete"}',
	'{"log":"b90627b8f429: Pull complete"}',
	'{"log":"Digest: sha256:25a0ee122bb0"}',
	'{"log":"Status: Downloaded newer image for nginx:alpine"}',
	'{"log":" Network web-stack_default Creating "}',
	'{"log":" Network web-stack_default Created "}',
	'{"log":" Container web-stack-db-1 Creating "}',
	'{"log":" Container web-stack-web-1 Creating "}',
	'{"log":" Container web-stack-db-1 Created "}',
	'{"log":" Container web-stack-web-1 Created "}',
	'{"log":" Container web-stack-db-1 Starting "}',
	'{"log":" Container web-stack-db-1 Started "}'
];

async function* decoded(lines: readonly string[], failure?: Error) {
	for (const line of lines) {
		const event = decodeNDJSONLine(line, OperationStreamEvent.decode);
		if (event) yield event;
	}
	if (failure) throw failure;
}

const state = () => useDeploymentProgressStore.getState();
const phase = (name: string) => state().services[name]?.phase;
const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 20));

async function runOperation(
	lines: readonly string[],
	options: { onEvent?: (event: OperationStreamEvent) => void; failure?: Error } = {}
) {
	const calls: unknown[] = [];
	const record =
		(kind: string) =>
		(...args: unknown[]) => {
			calls.push([kind, ...args.filter((arg) => typeof arg !== 'function')]);
		};
	const deps: OperationStoreDeps = {
		hasClient: () => true,
		clientGeneration: () => 1,
		openDefaultSheet: record('sheet'),
		showActivityToast: record('activityToast'),
		finishActivityToast: record('finishToast'),
		dismissActivityToast: record('dismissToast'),
		showInfoToast: (title) => record('infoToast')(title),
		showErrorToast: (title) => record('errorToast')(title),
		startLiveActivity: record('liveStart'),
		updateLiveActivity: record('liveUpdate'),
		finishLiveActivity: record('liveFinish'),
		notifyHaptic: record('haptic'),
		flushDelayMs: 0
	};
	const store = createOperationStore(deps);
	store.getState().start({
		kind: 'projectDeployment',
		projectKind: 'up',
		dedupeKey: 'project:0:p1:up',
		envID: '0',
		targetID: 'p1',
		targetName: 'web-stack',
		environmentName: 'Local',
		title: 'Deploy web-stack',
		systemImage: 'shippingbox.fill',
		run: (ctx) =>
			streamOperationEvents(decoded(lines, options.failure), ctx, { onEvent: options.onEvent })
	});
	await settled();
	return { calls, operation: store.getState().operation };
}

afterEach(resetDeploymentProgress);

describe('deploymentPlan', () => {
	it('groups replicas and keeps the configured image and container name', () => {
		const result = deploymentPlan(
			runtime(
				[
					{
						name: 'web',
						image: 'sha256:0123',
						status: 'running',
						containerName: 'shop-web-1',
						serviceConfig: { image: 'nginx:alpine' }
					},
					{
						name: 'web',
						image: 'sha256:0123',
						status: 'exited',
						containerName: 'shop-web-2',
						serviceConfig: { image: 'nginx:alpine' }
					},
					{
						name: 'api',
						image: '',
						status: 'stopped',
						serviceConfig: { build: { context: '.' }, container_name: 'the-api' }
					},
					{ name: 'removed', image: 'old', status: 'running', containerName: 'shop-removed-1' }
				],
				{ composeName: 'shop' }
			)
		);
		assert.deepEqual(result, {
			composeName: 'shop',
			services: [
				{
					name: 'web',
					image: 'nginx:alpine',
					builds: false,
					containerNames: ['shop-web-1', 'shop-web-2'],
					containers: [
						{ name: 'shop-web-1', status: 'running' },
						{ name: 'shop-web-2', status: 'exited' }
					]
				},
				{
					name: 'api',
					image: undefined,
					builds: true,
					containerNames: ['the-api'],
					containers: [{ name: undefined, status: 'stopped' }]
				}
			]
		});
	});

	it('uses the running containers when the server sends no configuration', () => {
		const result = deploymentPlan(
			runtime([{ name: 'db', image: 'postgres:17', status: 'running', containerName: 'x-db-1' }])
		);
		assert.deepEqual(
			result.services.map(({ name, image }) => ({ name, image })),
			[{ name: 'db', image: 'postgres:17' }]
		);
	});
});

describe('deployment progress store', () => {
	it('loads, follows the stream and finishes with the state on the server', async () => {
		const progress = beginDeploymentProgress({
			kind: 'up',
			projectName: 'web-stack',
			flushDelayMs: 0
		});
		assert.equal(state().isLoading, true);
		progress.setPlan(plan);
		assert.equal(state().isLoading, false);
		assert.deepEqual(state().order, ['db', 'web']);

		const { operation } = await runOperation([...wireLines, '{"done":true}'], {
			onEvent: progress.apply
		});
		assert.equal(operation?.status.kind, 'success');
		assert.deepEqual([phase('db'), phase('web')], ['running', 'created']);

		progress.succeed();
		assert.deepEqual([phase('db'), phase('web')], ['running', 'running']);
		progress.reconcile(
			deploymentPlan(
				runtime([
					{ name: 'db', image: 'postgres:17', status: 'running' },
					{ name: 'web', image: 'nginx:alpine', status: 'exited' }
				])
			)
		);
		assert.deepEqual([phase('db'), phase('web')], ['running', 'finished']);
	});

	it('leaves Live Activities and toasts exactly as they were', async () => {
		const failure = ArcaneError.server(
			'OPERATION_FAILED',
			'failed to deploy project: container web-stack-db-1 exited (1)'
		);
		for (const options of [{}, { failure }]) {
			const progress = beginDeploymentProgress({ kind: 'up', projectName: 'web-stack' });
			progress.setPlan(plan);
			const before = await runOperation(wireLines, options);
			const after = await runOperation(wireLines, { ...options, onEvent: progress.apply });
			assert.ok(before.calls.length > 3);
			assert.deepEqual(after.calls, before.calls);
			assert.deepEqual(after.operation?.lines, before.operation?.lines);
		}
	});

	it('only notifies the row that changed', async () => {
		const progress = beginDeploymentProgress({
			kind: 'up',
			projectName: 'web-stack',
			flushDelayMs: 0
		});
		progress.setPlan(plan);
		const changes: string[] = [];
		const unsubscribe = useDeploymentProgressStore.subscribe((next, previous) => {
			for (const name of next.order)
				if (next.services[name] !== previous.services[name]) changes.push(name);
			if (next.order !== previous.order) changes.push('order');
		});
		for (const line of ['alpine: Pulling from library/nginx', 'aaaaaaaaaaaa: Pulling fs layer']) {
			progress.apply({ log: line });
			await settled();
		}
		progress.apply({ log: 'Digest: sha256:25a0ee122bb0' });
		await settled();
		unsubscribe();
		assert.deepEqual(changes, ['web', 'web']);
	});

	it('groups a burst of events into one update', async () => {
		const progress = beginDeploymentProgress({
			kind: 'up',
			projectName: 'web-stack',
			flushDelayMs: 5
		});
		progress.setPlan(plan);
		let updates = 0;
		const unsubscribe = useDeploymentProgressStore.subscribe(() => {
			updates += 1;
		});
		progress.apply({ log: 'alpine: Pulling from library/nginx' });
		for (let index = 0; index < 500; index++)
			progress.apply({ log: `layer${index}: Pulling fs layer` });
		await settled();
		unsubscribe();
		assert.equal(updates, 1);
		assert.equal(state().services.web?.layersTotal, 500);
	});

	it('ignores a previous run after a retry', async () => {
		const first = beginDeploymentProgress({ kind: 'up', projectName: 'web-stack' });
		first.setPlan(plan);
		first.fail('failed to deploy project: container web-stack-db-1 exited (1)');
		assert.equal(phase('db'), 'failed');

		const second = beginDeploymentProgress({ kind: 'up', projectName: 'web-stack' });
		first.reconcile(plan);
		first.apply({ log: ' Container web-stack-db-1 Started ' });
		assert.deepEqual([state().isLoading, state().order.length], [true, 0]);
		second.setPlan(plan);
		assert.deepEqual([phase('db'), phase('web')], ['waiting', 'waiting']);
	});

	it('stops loading when the services cannot be read', () => {
		const progress = beginDeploymentProgress({ kind: 'up', projectName: 'web-stack' });
		progress.setPlan(undefined);
		assert.deepEqual([state().isLoading, state().order.length], [false, 0]);
	});
});

describe('reportDeploymentFailure', () => {
	const failWith = (error: unknown, signal = new AbortController().signal) => {
		const progress = beginDeploymentProgress({ kind: 'up', projectName: 'web-stack' });
		progress.setPlan(plan);
		progress.apply({ log: ' Container web-stack-db-1 Starting ' });
		reportDeploymentFailure(progress, error, signal);
		return [phase('db'), phase('web'), state().message];
	};

	it('separates server errors, lost connections and cancellation', () => {
		assert.deepEqual(failWith(ArcaneError.server('OPERATION_FAILED', 'compose file is invalid')), [
			'interrupted',
			'notStarted',
			'compose file is invalid'
		]);
		const [db, web, message] = failWith(ArcaneError.transport('Network request failed'));
		assert.deepEqual([db, web], ['unknown', 'unknown']);
		assert.ok(message);
		assert.deepEqual(failWith(new CancellationError()), ['cancelled', 'cancelled', undefined]);
		const aborted = new AbortController();
		aborted.abort();
		assert.deepEqual(failWith(new Error('socket closed'), aborted.signal), [
			'cancelled',
			'cancelled',
			undefined
		]);
	});
});
