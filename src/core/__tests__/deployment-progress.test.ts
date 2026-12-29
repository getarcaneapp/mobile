import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import type { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';

import {
	createDeploymentTracker,
	type DeploymentKind,
	type DeploymentPlan,
	type DeploymentSnapshot,
	type PlannedService
} from '../deployment-progress';

type Tracker = ReturnType<typeof createDeploymentTracker>;

const service = (name: string, options: Partial<PlannedService> = {}): PlannedService => ({
	name,
	builds: false,
	containerNames: [],
	containers: [{ status: 'stopped' }],
	...options
});

const existing = (name: string, image: string, containerName: string): PlannedService =>
	service(name, {
		image,
		containerNames: [containerName],
		containers: [{ name: containerName, status: 'running' }]
	});

function tracked(services: PlannedService[], kind: DeploymentKind = 'up', composeName?: string) {
	const tracker = createDeploymentTracker({ kind, projectName: 'web-stack' });
	tracker.setPlan({ composeName, services });
	return tracker;
}

const event = (raw: string): OperationStreamEvent => ({ log: raw });

function feed(tracker: Tracker, lines: readonly string[]) {
	for (const line of lines) tracker.apply(event(line));
}

const compose = (kind: string, name: string, status: string) => ` ${kind} ${name} ${status} `;
const container = (name: string, status: string) => compose('Container', name, status);

const pullHeader = (image: string, tag: string) => `${tag}: Pulling from ${image}`;
const pulled = (reference: string) => `Status: Downloaded newer image for ${reference}`;

const phases = ({ order, services }: DeploymentSnapshot) =>
	Object.fromEntries(order.map((name) => [name, services[name]?.phase]));

const done: OperationStreamEvent = { done: true };

function finish(tracker: Tracker, runtime?: DeploymentPlan) {
	tracker.apply(done);
	tracker.succeed();
	if (runtime) tracker.reconcile(runtime);
	return tracker.snapshot();
}

describe('image pulls', () => {
	it('combines layers into one value per image', () => {
		const tracker = tracked([service('nginx', { image: 'nginx:alpine' })]);
		assert.deepEqual(phases(tracker.snapshot()), { nginx: 'waiting' });

		feed(tracker, [pullHeader('library/nginx', 'alpine')]);
		assert.deepEqual(tracker.snapshot().services.nginx, { name: 'nginx', phase: 'pulling' });

		feed(tracker, [
			'fe837e6077ba: Pulling fs layer',
			'b90627b8f429: Pulling fs layer',
			'77a945055765: Pulling fs layer',
			'6ce721e28a66: Pulling fs layer'
		]);
		assert.deepEqual(tracker.snapshot().services.nginx, {
			name: 'nginx',
			phase: 'pulling',
			progress: 0,
			layerStep: 'downloading',
			layersDone: 0,
			layersTotal: 4
		});

		feed(tracker, ['6ce721e28a66: Download complete', '77a945055765: Verifying Checksum']);
		assert.deepEqual(tracker.snapshot().services.nginx, {
			name: 'nginx',
			phase: 'pulling',
			progress: 0.25,
			layerStep: 'downloading',
			layersDone: 2,
			layersTotal: 4
		});

		feed(tracker, [
			'fe837e6077ba: Download complete',
			'b90627b8f429: Download complete',
			'b90627b8f429: Pull complete'
		]);
		assert.deepEqual(tracker.snapshot().services.nginx, {
			name: 'nginx',
			phase: 'pulling',
			progress: 0.625,
			layerStep: 'extracting',
			layersDone: 1,
			layersTotal: 4
		});
	});

	it('leaves out blobs that are not layers', () => {
		const tracker = tracked([service('nginx', { image: 'nginx:alpine' })]);
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			'fe837e6077ba: Pulling fs layer',
			'3d2a744d1847: Download complete',
			'dd1f33ae2673: Download complete',
			'fe837e6077ba: Download complete'
		]);
		const { layersDone, layersTotal } = tracker.snapshot().services.nginx!;
		assert.deepEqual([layersDone, layersTotal], [0, 1]);
	});

	it('shares progress between services that use the same image', () => {
		const tracker = tracked([
			service('web', { image: 'ghcr.io/acme/app:1.2' }),
			service('worker', { image: 'ghcr.io/acme/app:1.2' }),
			service('db', { image: 'postgres:17' })
		]);
		feed(tracker, [
			pullHeader('acme/app', '1.2'),
			'aaaaaaaaaaaa: Already exists',
			'bbbbbbbbbbbb: Pulling fs layer'
		]);
		const pulling = tracker.snapshot();
		assert.equal(pulling.services.web?.progress, 0.5);
		assert.equal(pulling.services.worker?.progress, 0.5);
		assert.equal(pulling.services.db?.phase, 'waiting');

		feed(tracker, [
			'bbbbbbbbbbbb: Pull complete',
			'Digest: sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8',
			pulled('ghcr.io/acme/app:1.2'),
			pullHeader('library/postgres', '17')
		]);
		assert.deepEqual(phases(tracker.snapshot()), {
			db: 'pulling',
			web: 'ready',
			worker: 'ready'
		});
	});

	it('handles cached and up to date images', () => {
		const tracker = tracked([
			service('cache', { image: 'redis' }),
			service('web', { image: 'nginx:alpine' })
		]);
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			'Digest: sha256:25a0ee122bb0',
			'Status: Image is up to date for nginx:alpine'
		]);
		assert.deepEqual(phases(tracker.snapshot()), { cache: 'waiting', web: 'ready' });
	});

	it('matches digests, default tags and registries with ports', () => {
		const tracker = tracked([
			service('a', { image: 'nginx:1.27@sha256:abc123' }),
			service('b', { image: 'redis' }),
			service('c', { image: 'localhost:5000/team/app' })
		]);
		feed(tracker, [pullHeader('library/nginx', 'sha256:abc123'), 'aaaaaaaaaaaa: Pulling fs layer']);
		assert.equal(tracker.snapshot().services.a?.layersTotal, 1);
		feed(tracker, [
			pulled('nginx:1.27@sha256:abc123'),
			pullHeader('library/redis', 'latest'),
			pulled('redis:latest'),
			pullHeader('team/app', 'latest')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { a: 'ready', b: 'ready', c: 'pulling' });
	});

	it('keeps two registries with the same repository apart', () => {
		const tracker = tracked([
			service('a', { image: 'ghcr.io/acme/app:1' }),
			service('b', { image: 'quay.io/acme/app:1' })
		]);
		feed(tracker, [
			pullHeader('acme/app', '1'),
			pulled('ghcr.io/acme/app:1'),
			pullHeader('acme/app', '1')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { a: 'ready', b: 'pulling' });
	});

	it('uses byte counts from servers that send them', () => {
		const tracker = tracked([service('web', { image: 'nginx:alpine' })]);
		tracker.apply({ id: 'alpine', status: 'Pulling from library/nginx' });
		tracker.apply({ id: 'a', status: 'Pulling fs layer', progressDetail: {} });
		tracker.apply({ id: 'b', status: 'Pulling fs layer', progressDetail: {} });
		tracker.apply({
			id: 'a',
			status: 'Downloading',
			progressDetail: { current: 50, total: 100 }
		});
		assert.equal(tracker.snapshot().services.web?.progress, 0.125);
		tracker.apply({ id: 'a', status: 'Download complete' });
		tracker.apply({ id: 'b', status: 'Download complete' });
		tracker.apply({ id: 'a', status: 'Extracting', progressDetail: { current: 1, total: 2 } });
		assert.equal(tracker.snapshot().services.web?.progress, 0.625);
		tracker.apply({ status: 'Status: Downloaded newer image for nginx:alpine' });
		assert.deepEqual(phases(tracker.snapshot()), { web: 'ready' });
	});

	it('starts over when a pull is retried or repeated', () => {
		const tracker = tracked([service('web', { image: 'nginx:alpine' })], 'redeploy');
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			'aaaaaaaaaaaa: Pulling fs layer',
			'aaaaaaaaaaaa: Pull complete',
			pullHeader('library/nginx', 'alpine'),
			'aaaaaaaaaaaa: Pulling fs layer'
		]);
		assert.equal(tracker.snapshot().services.web?.progress, 0);
		feed(tracker, [pulled('nginx:alpine'), pullHeader('library/nginx', 'alpine')]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'pulling' });
	});

	it('reads pulls made by Compose itself without guessing their progress', () => {
		const tracker = tracked([
			service('web', { image: 'nginx:alpine' }),
			service('db', { image: 'postgres:17' })
		]);
		feed(tracker, [
			compose('Image', 'nginx:alpine', 'Pulling'),
			compose('Image', 'postgres:17', 'Pulling'),
			' fe837e6077ba Downloading 12.3MB',
			compose('Image', 'postgres:17', 'Pulled')
		]);
		assert.deepEqual(tracker.snapshot().services.web, { name: 'web', phase: 'pulling' });
		assert.equal(tracker.snapshot().services.db?.phase, 'ready');
	});
});

describe('containers', () => {
	it('follows a v2 deployment from pull to running', () => {
		const tracker = tracked([
			service('db', { image: 'postgres:17' }),
			service('nginx', { image: 'nginx:alpine' })
		]);
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			pulled('nginx:alpine'),
			compose('Network', 'web-stack_default', 'Creating'),
			compose('Network', 'web-stack_default', 'Created'),
			container('web-stack-db-1', 'Creating'),
			container('web-stack-nginx-1', 'Creating')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'creating', nginx: 'creating' });
		feed(tracker, [
			container('web-stack-db-1', 'Created'),
			container('web-stack-nginx-1', 'Created'),
			container('web-stack-db-1', 'Starting')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'starting', nginx: 'created' });
		feed(tracker, [container('web-stack-db-1', 'Started'), container('web-stack-db-1', 'Waiting')]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'checking', nginx: 'created' });
		feed(tracker, [
			container('web-stack-db-1', 'Healthy'),
			container('web-stack-nginx-1', 'Starting'),
			container('web-stack-nginx-1', 'Started'),
			container('web-stack-nginx-1', 'Waiting'),
			container('web-stack-nginx-1', 'Healthy')
		]);
		assert.deepEqual(phases(finish(tracker)), { db: 'running', nginx: 'running' });
	});

	it('reads the health lines Arcane v3 adds itself', () => {
		const tracker = tracked([service('db')]);
		feed(tracker, [container('web-stack-db-1', 'Started'), 'Container web-stack-db-1 Waiting']);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'checking' });
		feed(tracker, ['Container web-stack-db-1 Healthy']);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'running' });
	});

	it('shows untouched and recreated containers', () => {
		const tracker = tracked([
			existing('db', 'postgres:17', 'web-stack-db-1'),
			existing('web', 'nginx:alpine', 'custom-name')
		]);
		feed(tracker, [container('web-stack-db-1', 'Running'), container('custom-name', 'Recreate')]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'running', web: 'creating' });
		feed(tracker, [container('custom-name', 'Recreated'), container('custom-name', 'Starting')]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'running', web: 'starting' });
	});

	it('tells services with overlapping names apart', () => {
		const tracker = tracked([service('db'), service('my-db'), service('constructor')]);
		feed(tracker, [
			container('web-stack-my-db-1', 'Starting'),
			container('web-stack-db-1', 'Created'),
			container('web-stack-constructor-1', 'Started')
		]);
		assert.deepEqual(phases(tracker.snapshot()), {
			constructor: 'running',
			db: 'created',
			'my-db': 'starting'
		});
	});

	it('uses the Compose name when it differs from the project name', () => {
		const tracker = tracked([service('db')], 'up', 'renamed');
		feed(tracker, [
			container('renamed-db-1', 'Starting'),
			container('renamed-old-db-1', 'Started')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'starting' });
	});

	it('is only running once every replica is', () => {
		const tracker = tracked([service('web')]);
		feed(tracker, [
			container('web-stack-web-1', 'Started'),
			container('web-stack-web-2', 'Starting')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'starting' });
		feed(tracker, [container('web-stack-web-2', 'Started')]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'running' });
	});

	it('forgets removed replicas and ignores orphans', () => {
		const tracker = tracked([service('web')], 'up', 'web-stack');
		feed(tracker, [
			container('web-stack-web-1', 'Running'),
			container('web-stack-web-2', 'Stopping'),
			container('web-stack-web-2', 'Stopped'),
			container('web-stack-web-2', 'Removing'),
			container('web-stack-web-2', 'Removed'),
			container('web-stack-old-web-1', 'Stopping')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'running' });
	});

	it('reads the per service events of v2.0 to v2.5', () => {
		const tracker = tracked([service('db'), service('web')]);
		const state = (name: string, fields: OperationStreamEvent) =>
			tracker.apply({ type: 'deploy', service: name, ...fields });
		tracker.apply({ type: 'deploy', phase: 'begin' });
		state('db', { phase: 'service_state', state: 'created', status: 'Created' });
		state('web', { phase: 'service_state', state: 'exited', status: 'Exited (1) 2 days ago' });
		assert.deepEqual(phases(tracker.snapshot()), { db: 'created', web: 'waiting' });
		state('db', { phase: 'service_waiting_healthy', state: 'running', health: 'starting' });
		state('web', { phase: 'service_status', state: 'running', health: '' });
		assert.deepEqual(phases(tracker.snapshot()), { db: 'checking', web: 'running' });
		tracker.apply({ type: 'deploy', phase: 'complete' });
		tracker.succeed();
		assert.deepEqual(phases(tracker.snapshot()), { db: 'running', web: 'running' });
	});
});

describe('builds', () => {
	it('marks a built service ready when BuildKit names its image', () => {
		const tracker = tracked([
			service('api', { image: 'acme/api:dev', builds: true }),
			service('db', { image: 'postgres:17' })
		]);
		feed(tracker, [
			'#1 [internal] load build definition from Dockerfile',
			'#7 [build 2/4] COPY . .'
		]);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'building', db: 'waiting' });
		feed(tracker, ['#9 naming to docker.io/acme/api:dev done', '#9 DONE 0.1s']);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'ready', db: 'waiting' });
	});

	it('recognizes the tag Arcane gives services without an image', () => {
		const tracker = tracked([service('api', { builds: true }), service('jobs', { builds: true })]);
		feed(tracker, [
			'#5 [1/2] FROM docker.io/library/node:22',
			'#9 naming to arcane.local/web-stack-1a2b3c4d/api:latest done'
		]);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'ready', jobs: 'waiting' });
		feed(tracker, ['Step 1/4 : FROM node:22']);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'ready', jobs: 'building' });
	});
});

describe('failures', () => {
	const pullError =
		'failed to prepare project images for deploy: failed to pull image nginx:nope: failed to pull image nginx:nope: failed to initiate image pull for nginx:nope: Error response from daemon: manifest for nginx:nope not found: manifest unknown';

	it('names the service whose image could not be pulled', () => {
		const tracker = tracked([
			service('cache', { image: 'redis:8' }),
			service('db', { image: 'postgres:17' }),
			service('web', { image: 'nginx:nope' })
		]);
		feed(tracker, [pullHeader('library/redis', '8'), pulled('redis:8')]);
		tracker.fail(pullError);
		const snapshot = tracker.snapshot();
		assert.deepEqual(snapshot.order, ['web', 'cache', 'db']);
		assert.deepEqual(snapshot.services.web, { name: 'web', phase: 'failed', message: pullError });
		assert.equal(snapshot.services.cache?.phase, 'notStarted');
		assert.equal(snapshot.services.db?.phase, 'notStarted');
		assert.equal(snapshot.message, undefined);
	});

	it('shows a shared failure message once', () => {
		const tracker = tracked([
			service('web', { image: 'nginx:nope' }),
			service('worker', { image: 'nginx:nope' })
		]);
		tracker.fail(pullError);
		const { services } = tracker.snapshot();
		assert.deepEqual(services.web, { name: 'web', phase: 'failed', message: pullError });
		assert.deepEqual(services.worker, { name: 'worker', phase: 'failed', message: undefined });
	});

	it('finds the dependency that stopped the others from starting', () => {
		const message =
			'failed to deploy project: dependency failed to start: container web-stack-db-1 is unhealthy';
		const tracker = tracked([service('api'), service('cache'), service('db')]);
		feed(tracker, [
			container('web-stack-db-1', 'Started'),
			container('web-stack-cache-1', 'Started'),
			container('web-stack-api-1', 'Created'),
			container('web-stack-db-1', 'Waiting'),
			container('web-stack-db-1', 'Error dependency db failed to start'),
			container('web-stack-api-1', 'condition "service_healthy" of service "db" not met')
		]);
		tracker.fail(message);
		const snapshot = tracker.snapshot();
		assert.deepEqual(phases(snapshot), { api: 'notStarted', cache: 'running', db: 'failed' });
		assert.equal(snapshot.services.db?.message, message);
	});

	it('keeps the full daemon error of a container that did not start', () => {
		const daemon =
			'Error response from daemon: driver failed programming external connectivity: Bind for 0.0.0.0:80 failed: port is already allocated';
		const tracker = tracked([service('api'), service('web')]);
		feed(tracker, [
			container('web-stack-api-1', 'Starting'),
			container('web-stack-web-1', 'Starting'),
			container('web-stack-web-1', daemon)
		]);
		assert.deepEqual(tracker.snapshot().services.web, {
			name: 'web',
			phase: 'failed',
			message: daemon
		});
		feed(tracker, [container('web-stack-api-1', 'context canceled')]);
		tracker.fail(`failed to deploy project: ${daemon}`);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'interrupted', web: 'failed' });
	});

	it('names a container that exited after starting', () => {
		const tracker = tracked([service('api'), service('web')]);
		feed(tracker, [
			container('web-stack-api-1', 'Started'),
			container('web-stack-web-1', 'Started')
		]);
		tracker.fail('failed to deploy project: container web-stack-web-1 exited (1)');
		assert.deepEqual(phases(tracker.snapshot()), { api: 'running', web: 'failed' });
	});

	it('blames the services still being checked when the wait times out', () => {
		const tracker = tracked([service('api'), service('db')]);
		feed(tracker, [
			container('web-stack-api-1', 'Healthy'),
			container('web-stack-db-1', 'Waiting')
		]);
		tracker.fail(
			"deployment timed out waiting for services - long-running 'service_healthy'/'service_completed_successfully' dependencies may need a higher Deploy Wait Timeout setting, and 'service_healthy' requires a healthcheck: application not healthy after 5m0s"
		);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'running', db: 'failed' });
	});

	it('shows the message on its own when no service caused it', () => {
		const message = 'pre-deploy lifecycle hook failed: exit status 1';
		const tracker = tracked([service('api', { image: 'acme/api' }), service('db')]);
		tracker.fail(message);
		const snapshot = tracker.snapshot();
		assert.equal(snapshot.message, message);
		assert.deepEqual(phases(snapshot), { api: 'notStarted', db: 'notStarted' });
	});

	it('does not blame an old container that exited before the deployment', () => {
		const tracker = tracked([service('job')]);
		tracker.apply({
			type: 'deploy',
			phase: 'service_state',
			service: 'job',
			state: 'exited',
			status: 'Exited (1) 2 days ago'
		});
		tracker.fail('failed to deploy project: network web not found');
		assert.deepEqual(phases(tracker.snapshot()), { job: 'notStarted' });
	});

	it('blames a container that exited during the deployment', () => {
		const tracker = tracked([service('job'), service('web')]);
		const state = (name: string, value: string, status: string) =>
			tracker.apply({
				type: 'deploy',
				phase: 'service_state',
				service: name,
				state: value,
				status
			});
		state('web', 'running', 'Up 1 second');
		state('job', 'running', 'Up 1 second');
		state('job', 'exited', 'Exited (3) 1 second ago');
		tracker.fail('failed to deploy project: something went wrong');
		assert.deepEqual(phases(tracker.snapshot()), { job: 'failed', web: 'running' });
	});

	it('splits the errors of a project pull between its services', () => {
		const tracker = tracked(
			[
				service('api', { builds: true, image: 'acme/api' }),
				service('db', { image: 'postgres:17' }),
				service('job', { image: 'acme/job:1' }),
				service('web', { image: 'nginx:nope' })
			],
			'pull'
		);
		feed(tracker, [pullHeader('library/postgres', '17'), pulled('postgres:17')]);
		tracker.fail(
			'pull acme/job:1: failed to pull image acme/job:1: denied\npull nginx:nope: failed to pull image nginx:nope: not found'
		);
		const { order, services } = tracker.snapshot();
		assert.deepEqual(order, ['job', 'web', 'db']);
		assert.equal(services.job?.message, 'pull acme/job:1: failed to pull image acme/job:1: denied');
		assert.equal(
			services.web?.message,
			'pull nginx:nope: failed to pull image nginx:nope: not found'
		);
		assert.equal(services.db?.phase, 'pulled');
	});

	it('continues a redeploy with local images after a failed pull', () => {
		const tracker = tracked([service('web', { image: 'nginx:alpine' })], 'redeploy');
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			'aaaaaaaaaaaa: Pulling fs layer',
			'WARNING: failed to pull project images; deploying with local images:',
			'pull nginx:alpine: failed to pull image nginx:alpine: timeout'
		]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'waiting' });
		feed(tracker, [container('web-stack-web-1', 'Recreate')]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'creating' });
	});

	it('does not call unfinished services failed when cancelled or disconnected', () => {
		const start = () => {
			const tracker = tracked([service('api'), service('db')]);
			feed(tracker, [
				container('web-stack-db-1', 'Started'),
				container('web-stack-api-1', 'Starting')
			]);
			return tracker;
		};
		const cancelled = start();
		cancelled.cancel();
		assert.deepEqual(phases(cancelled.snapshot()), { api: 'cancelled', db: 'running' });
		assert.equal(cancelled.snapshot().message, undefined);

		const lost = start();
		lost.lose('Connection lost');
		assert.deepEqual(phases(lost.snapshot()), { api: 'unknown', db: 'running' });
		assert.equal(lost.snapshot().message, 'Connection lost');
	});
});

describe('missed events', () => {
	it('shows no numbers when the start of a pull was missed', () => {
		const tracker = tracked([service('web', { image: 'nginx:alpine' })]);
		feed(tracker, ['aaaaaaaaaaaa: Pull complete', 'bbbbbbbbbbbb: Pull complete']);
		assert.deepEqual(tracker.snapshot().services.web, { name: 'web', phase: 'pulling' });
		feed(tracker, [pulled('nginx:alpine')]);
		assert.deepEqual(phases(tracker.snapshot()), { web: 'ready' });
	});

	it('does not guess which image an unnamed pull belongs to', () => {
		const tracker = tracked([
			service('db', { image: 'postgres:17' }),
			service('web', { image: 'nginx:alpine' })
		]);
		feed(tracker, ['aaaaaaaaaaaa: Pulling fs layer']);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'waiting', web: 'waiting' });
	});

	it('picks up part way through the container phase', () => {
		const tracker = tracked([service('db'), service('web')]);
		feed(tracker, [container('web-stack-web-1', 'Started')]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'waiting', web: 'running' });
	});

	it('takes the final states from the server after success', () => {
		const tracker = tracked([service('db'), service('migrate'), service('spare'), service('web')]);
		feed(tracker, [
			container('web-stack-migrate-1', 'Started'),
			container('web-stack-web-1', 'Started')
		]);
		const running = (name: string, status: string) => service(name, { containers: [{ status }] });
		const snapshot = finish(tracker, {
			services: [
				running('db', 'running'),
				running('migrate', 'exited'),
				running('spare', 'stopped'),
				running('web', 'running')
			]
		});
		assert.deepEqual(phases(snapshot), {
			db: 'running',
			migrate: 'finished',
			spare: 'stopped',
			web: 'running'
		});
	});

	it('does not call a service running when a replica is down', () => {
		const names = ['down', 'finished', 'restarting', 'up'];
		const tracker = tracked(names.map((name) => service(name)));
		const replicas = (name: string, ...statuses: string[]) =>
			service(name, { containers: statuses.map((status) => ({ status })) });
		const snapshot = finish(tracker, {
			services: [
				replicas('down', 'running', 'exited'),
				replicas('finished', 'exited', 'exited'),
				replicas('restarting', 'restarting', 'running'),
				replicas('up', 'running', 'running')
			]
		});
		assert.deepEqual(phases(snapshot), {
			down: 'partial',
			finished: 'finished',
			restarting: 'partial',
			up: 'running'
		});
	});

	it('keeps a one-shot service finished when the server cannot be asked', () => {
		const tracker = tracked([service('job')]);
		const state = (value: string, status: string) =>
			tracker.apply({
				type: 'deploy',
				phase: 'service_state',
				service: 'job',
				state: value,
				status
			});
		state('running', 'Up 1 second');
		state('exited', 'Exited (0) 1 second ago');
		state('exited', 'Exited (0) 2 seconds ago');
		assert.deepEqual(phases(tracker.snapshot()), { job: 'finished' });
		tracker.succeed();
		tracker.reconcile(undefined);
		assert.deepEqual(phases(tracker.snapshot()), { job: 'finished' });
	});

	it('admits what it cannot know when the server cannot be asked', () => {
		const tracker = tracked([service('db'), service('web')]);
		feed(tracker, [container('web-stack-web-1', 'Starting')]);
		tracker.succeed();
		tracker.reconcile(undefined);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'unknown', web: 'unknown' });
	});

	it('applies earlier events when the services arrive late', () => {
		const tracker = createDeploymentTracker({ kind: 'up', projectName: 'Web-Stack' });
		feed(tracker, [
			pullHeader('library/nginx', 'alpine'),
			'aaaaaaaaaaaa: Pulling fs layer',
			'aaaaaaaaaaaa: Download complete'
		]);
		assert.deepEqual(tracker.snapshot().order, []);
		tracker.setPlan({ services: [service('web', { image: 'nginx:alpine' })] });
		assert.equal(tracker.snapshot().services.web?.progress, 0.5);
	});

	it('falls back to container names when the services never arrive', () => {
		const tracker = createDeploymentTracker({ kind: 'up', projectName: 'Web-Stack' });
		feed(tracker, [
			container('web-stack-api-1', 'Started'),
			container('web-stack-db-1', 'Starting')
		]);
		assert.deepEqual(phases(tracker.snapshot()), { api: 'running', db: 'starting' });
	});
});

describe('project pulls', () => {
	it('ends with pulled images and says what was left out', () => {
		const tracker = tracked(
			[service('db', { image: 'postgres:17' }), service('local', { image: 'acme/local' })],
			'pull'
		);
		feed(tracker, [pullHeader('library/postgres', '17'), pulled('postgres:17')]);
		assert.deepEqual(phases(tracker.snapshot()), { db: 'pulled', local: 'waiting' });
		assert.deepEqual(phases(finish(tracker)), { db: 'pulled', local: 'notPulled' });
	});
});

describe('snapshots', () => {
	it('keeps unchanged rows identical so only the changed row renders', () => {
		const tracker = tracked([service('api'), service('db')]);
		feed(tracker, [container('web-stack-db-1', 'Starting')]);
		const first = tracker.snapshot();
		feed(tracker, [container('web-stack-api-1', 'Creating')]);
		const second = tracker.snapshot();
		assert.equal(second.services.db, first.services.db);
		assert.notEqual(second.services.api, first.services.api);
		assert.equal(second.order, first.order);

		feed(tracker, ['unrelated output', container('web-stack-api-1', 'Creating')]);
		assert.equal(tracker.snapshot(), second);
	});
});
