import {
	consistsOf,
	isAsciiAlphanumeric,
	isDigits,
	isLowercaseHexDigit,
	isWhitespace,
	nonEmptyLines,
	splitWhere,
	trimCharacters,
	trimStartCharacters
} from '@/core/text';
import type { OperationStreamEvent } from '@/sdk/types/streaming/OperationStreamEvent';

export type DeploymentKind = 'up' | 'redeploy' | 'pull';

export type DeploymentServicePhase =
	| 'waiting'
	| 'pulling'
	| 'building'
	| 'ready'
	| 'creating'
	| 'created'
	| 'starting'
	| 'checking'
	| 'stopping'
	| 'running'
	| 'finished'
	| 'pulled'
	| 'failed'
	| 'partial'
	| 'stopped'
	| 'notStarted'
	| 'notPulled'
	| 'interrupted'
	| 'cancelled'
	| 'unknown';

export type DeploymentService = {
	name: string;
	phase: DeploymentServicePhase;
	progress?: number;
	layerStep?: 'downloading' | 'extracting';
	layersDone?: number;
	layersTotal?: number;
	message?: string;
};

export type PlannedContainer = { name?: string; status: string; health?: string };

export type PlannedService = {
	name: string;
	image?: string;
	builds: boolean;
	containerNames: string[];
	containers: PlannedContainer[];
};

export type DeploymentPlan = { composeName?: string; services: PlannedService[] };

export type DeploymentSnapshot = {
	order: readonly string[];
	services: Readonly<Record<string, DeploymentService>>;
	message?: string;
};

type Outcome =
	| { kind: 'success'; isConfirmed: boolean }
	| { kind: 'failure'; message: string }
	| { kind: 'cancelled' }
	| { kind: 'lost'; message: string };

type ImageKeys = { full: string; repository: string };
type Layer = { downloaded: number; extracted: number; isCounted: boolean };
type Pull = { image?: string; layers: Map<string, Layer> };
type TrackedContainer = {
	service?: string;
	phase: DeploymentServicePhase;
	message?: string;
	exitCode?: number;
};
type LiveService = Omit<DeploymentService, 'name'>;

const maxLayers = 2_000;
const maxContainers = 1_000;
const dockerHub = 'docker.io';

const containerPhases = new Map<string, DeploymentServicePhase>([
	['Creating', 'creating'],
	['Recreate', 'creating'],
	['Created', 'created'],
	['Recreated', 'created'],
	['Starting', 'starting'],
	['Restarting', 'starting'],
	['Waiting', 'checking'],
	['Started', 'running'],
	['Restarted', 'running'],
	['Running', 'running'],
	['Healthy', 'running'],
	['Exited', 'finished'],
	['Stopping', 'stopping'],
	['Stopped', 'stopping'],
	['Killing', 'stopping'],
	['Killed', 'stopping']
]);

const replicaPrecedence: readonly DeploymentServicePhase[] = [
	'failed',
	'interrupted',
	'notStarted',
	'waiting',
	'stopping',
	'creating',
	'created',
	'starting',
	'checking',
	'running',
	'finished'
];

const settledPhases = new Set<DeploymentServicePhase>(['running', 'finished', 'pulled', 'failed']);
const startedPhases = new Set<DeploymentServicePhase>([
	'creating',
	'created',
	'starting',
	'checking',
	'running'
]);
const neverStartedPhases = new Set<DeploymentServicePhase>([
	'waiting',
	'ready',
	'creating',
	'created',
	'notStarted'
]);

const layerStatuses = new Map<string, Partial<Layer>>([
	['Pulling fs layer', { isCounted: true }],
	['Waiting', { isCounted: true }],
	['Downloading', { isCounted: true }],
	['Verifying Checksum', { downloaded: 1 }],
	['Download complete', { downloaded: 1 }],
	['Extracting', { downloaded: 1, isCounted: true }],
	['Pull complete', { downloaded: 1, extracted: 1, isCounted: true }],
	['Already exists', { downloaded: 1, extracted: 1, isCounted: true }]
]);

const pulledStatusPrefixes = [
	'Status: Downloaded newer image for ',
	'Status: Image is up to date for '
];

function cut(value: string, separator: string): [string, string] | undefined {
	const index = value.indexOf(separator);
	return index < 0
		? undefined
		: [value.slice(0, index), value.slice(index + separator.length).trim()];
}

function repositoryKey(path: string, tag: string): string {
	return `${path}:${tag}`;
}

function parseImage(reference: string): ImageKeys | undefined {
	const trimmed = reference.trim();
	if (trimmed === '') return undefined;
	const [named, digest] = cut(trimmed, '@') ?? [trimmed, undefined];
	const slash = named.indexOf('/');
	const host = slash < 0 ? '' : named.slice(0, slash);
	const hasHost = host.includes('.') || host.includes(':') || host === 'localhost';
	const domain = !hasHost || host === 'index.docker.io' ? dockerHub : host;
	const rest = hasHost ? named.slice(slash + 1) : named;
	const colon = rest.lastIndexOf(':');
	const name = colon < 0 ? rest : rest.slice(0, colon);
	const tag = digest ?? (colon < 0 ? 'latest' : rest.slice(colon + 1));
	if (name === '' || tag === '') return undefined;
	const path = domain === dockerHub && !name.includes('/') ? `library/${name}` : name;
	const repository = repositoryKey(path, tag);
	return { full: `${domain}/${repository}`, repository };
}

function normalizedProjectName(name: string): string {
	let result = '';
	for (const character of name.toLowerCase())
		if (isAsciiAlphanumeric(character) || character === '_' || character === '-')
			result += character;
	return trimStartCharacters(result, '_-');
}

function withoutReplacementPrefix(name: string): string {
	return name.charAt(12) === '_' && consistsOf(name.slice(0, 12), isLowercaseHexDigit)
		? name.slice(13)
		: name;
}

function withoutReplicaIndex(name: string): string | undefined {
	const index = Math.max(name.lastIndexOf('-'), name.lastIndexOf('_'));
	return index > 0 && isDigits(name.slice(index + 1)) ? name.slice(0, index) : undefined;
}

function withoutProject(base: string, project: string): string | undefined {
	if (project === '' || base.length <= project.length + 1) return undefined;
	return base.startsWith(`${project}-`) || base.startsWith(`${project}_`)
		? base.slice(project.length + 1)
		: undefined;
}

function projectNamesFrom(plan: DeploymentPlan): string[] {
	const names = new Set<string>();
	if (plan.composeName) names.add(plan.composeName);
	for (const service of plan.services) {
		for (const { name } of service.containers) {
			const base = withoutReplicaIndex(withoutReplacementPrefix(name ?? ''));
			if (base?.endsWith(`-${service.name}`) || base?.endsWith(`_${service.name}`))
				names.add(base.slice(0, -(service.name.length + 1)));
		}
	}
	return [...names];
}

function exitCodeFrom(status: string | undefined): number | undefined {
	const code = cut(status ?? '', 'Exited (')?.[1].split(')')[0] ?? '';
	return isDigits(code) ? Number(code) : undefined;
}

function isAbortReason(text: string): boolean {
	return (
		text.startsWith('not started: ') ||
		text.startsWith('interrupted by ') ||
		text.startsWith('condition "')
	);
}

function parseContainerStatus(text: string): TrackedContainer | undefined {
	const phase = containerPhases.get(text);
	if (phase) return { phase };
	if (!text.includes(' ') || text.startsWith('Skipped')) return undefined;
	if (isAbortReason(text)) return { phase: 'notStarted' };
	if (text.startsWith('started, ') || text.includes('context canceled'))
		return { phase: 'interrupted' };
	const message =
		text.startsWith('Error ') && !text.startsWith('Error response ')
			? text.slice('Error '.length).trim()
			: text;
	return { phase: 'failed', message };
}

function messageTokens(message: string): string[] {
	return splitWhere(
		message,
		(character) => isWhitespace(character) || '"\'`,;()[]{}'.includes(character)
	).map((token) => trimCharacters(token, ':.'));
}

function sameService(
	a: DeploymentService | undefined,
	b: DeploymentService
): a is DeploymentService {
	return (
		a !== undefined &&
		a.phase === b.phase &&
		a.progress === b.progress &&
		a.layerStep === b.layerStep &&
		a.layersDone === b.layersDone &&
		a.layersTotal === b.layersTotal &&
		a.message === b.message
	);
}

function plannedImages(services: readonly PlannedService[]): Map<string, ImageKeys> {
	const images = new Map<string, ImageKeys>();
	for (const service of services) {
		const image = service.image === undefined ? undefined : parseImage(service.image);
		if (image) images.set(service.name, image);
	}
	return images;
}

function mentionsImage(tokens: readonly string[], service: PlannedService): boolean {
	const image = service.image === undefined ? undefined : parseImage(service.image);
	if (!image) return false;
	return tokens.some(
		(token) =>
			token === service.image || (token.includes(':') && parseImage(token)?.full === image.full)
	);
}

function pullDetail(pull: Pull): LiveService {
	if (pull.image === undefined) return { phase: 'pulling' };
	let total = 0;
	let downloaded = 0;
	let extracted = 0;
	let steps = 0;
	for (const layer of pull.layers.values()) {
		if (!layer.isCounted) continue;
		total += 1;
		steps += (layer.downloaded + layer.extracted) / 2;
		if (layer.downloaded >= 1) downloaded += 1;
		if (layer.extracted >= 1) extracted += 1;
	}
	if (total === 0) return { phase: 'pulling' };
	const isDownloading = downloaded < total;
	return {
		phase: 'pulling',
		progress: steps / total,
		layerStep: isDownloading ? 'downloading' : 'extracting',
		layersDone: isDownloading ? downloaded : extracted,
		layersTotal: total
	};
}

function runtimePhase(containers: PlannedContainer[]): DeploymentServicePhase {
	const every = (state: string) =>
		containers.length > 0 && containers.every(({ status }) => status === state);
	if (every('running')) return 'running';
	if (every('exited')) return 'finished';
	return containers.some(({ status }) => status === 'running') ? 'partial' : 'stopped';
}

export function createDeploymentTracker({
	kind,
	projectName
}: {
	kind: DeploymentKind;
	projectName: string;
}) {
	let plan: DeploymentPlan | undefined;
	let knownProjects: string[] = [];
	const guessedProject = normalizedProjectName(projectName);
	let runtime: ReadonlyMap<string, PlannedService> | undefined;
	let isReconciled = false;
	let outcome: Outcome | undefined;
	let isDone = false;
	let activePull: Pull | undefined;
	let isBuilding = false;
	let latest: DeploymentSnapshot = { order: [], services: {} };

	const pulledImages = new Map<string, string>();
	const composePulls = new Set<string>();
	const failedImages = new Map<string, string>();
	const buildingServices = new Set<string>();
	const builtServices = new Set<string>();
	const builtNames = new Set<string>();
	const containers = new Map<string, TrackedContainer>();

	const matchPlannedContainer = (
		rawName: string,
		requiresKnownProject: boolean
	): string | undefined => {
		const name = withoutReplacementPrefix(rawName);
		const services = plan?.services ?? [];
		const exact = services.find((service) => service.containerNames.includes(name));
		if (exact) return exact.name;
		const base = withoutReplicaIndex(name);
		if (base === undefined) return undefined;
		const named = (project: string) => {
			const candidate = withoutProject(base, project);
			return services.find((service) => service.name === candidate)?.name;
		};
		const known = knownProjects.find((project) => withoutProject(base, project) !== undefined);
		if (known !== undefined) return named(known);
		const guess = named(guessedProject);
		if (guess !== undefined || requiresKnownProject) return guess;
		let best: string | undefined;
		for (const service of services) {
			if (!base.endsWith(`-${service.name}`) && !base.endsWith(`_${service.name}`)) continue;
			if (service.name.length > (best?.length ?? 0)) best = service.name;
		}
		return best;
	};

	const nameWithoutPlan = (rawName: string): string => {
		const name = withoutReplacementPrefix(rawName);
		const base = withoutReplicaIndex(name);
		if (base === undefined) return name;
		return withoutProject(base, guessedProject) ?? base;
	};

	const serviceFor = (name: string, container: TrackedContainer): string | undefined =>
		container.service ?? (plan ? matchPlannedContainer(name, false) : nameWithoutPlan(name));

	const endImagePhase = () => {
		activePull = undefined;
		isBuilding = false;
		buildingServices.clear();
	};

	const track = (name: string, container: TrackedContainer) => {
		if (!containers.has(name) && containers.size >= maxContainers) return;
		containers.set(name, container);
	};

	const markBuilt = (reference: string) => {
		const image = parseImage(reference);
		if (!image) return;
		isBuilding = false;
		pulledImages.set(image.full, image.repository);
		const name = image.repository.slice(image.repository.lastIndexOf('/') + 1).split(':')[0];
		if (name) builtNames.add(name);
	};

	const startPull = (id: string, path: string) => {
		isBuilding = false;
		const image = repositoryKey(path, id);
		activePull = { image, layers: new Map() };
		const planned = [...plannedImages(plan?.services ?? []).values()].filter(
			({ repository }) => repository === image
		);
		if (planned.some(({ full }) => !pulledImages.has(full))) return;
		for (const [full, repository] of pulledImages)
			if (repository === image) pulledImages.delete(full);
	};

	const applyLayer = (
		id: string,
		status: string,
		detail: OperationStreamEvent['progressDetail']
	) => {
		const step = layerStatuses.get(status);
		if (!step) return false;
		activePull ??= { layers: new Map() };
		const known = activePull.layers.get(id);
		if (!known && activePull.layers.size >= maxLayers) return true;
		const layer = known ?? { downloaded: 0, extracted: 0, isCounted: false };
		const fraction =
			detail?.total !== undefined && detail.total > 0
				? Math.min(Math.max((detail.current ?? 0) / detail.total, 0), 1)
				: 0;
		activePull.layers.set(id, {
			downloaded: Math.max(
				layer.downloaded,
				step.downloaded ?? (status === 'Downloading' ? fraction : 0)
			),
			extracted: Math.max(
				layer.extracted,
				step.extracted ?? (status === 'Extracting' ? fraction : 0)
			),
			isCounted: layer.isCounted || step.isCounted === true
		});
		return true;
	};

	const applyPullStatus = (
		id: string,
		status: string,
		detail?: OperationStreamEvent['progressDetail']
	): boolean => {
		if (id !== '' && status.startsWith('Pulling from ')) {
			startPull(id, status.slice('Pulling from '.length).trim());
			return true;
		}
		if (id !== '') return applyLayer(id, status, detail);
		const prefix = pulledStatusPrefixes.find((candidate) => status.startsWith(candidate));
		if (prefix === undefined) return false;
		const image = parseImage(status.slice(prefix.length));
		if (image) pulledImages.set(image.full, image.repository);
		activePull = undefined;
		return true;
	};

	const applyContainerLine = (line: string) => {
		endImagePhase();
		const [name, status] = cut(line, ' ') ?? [line, ''];
		if (status === 'Removing' || status === 'Removed') {
			containers.delete(name);
			return;
		}
		const container = parseContainerStatus(status);
		if (container) track(name, container);
	};

	const applyImageLine = (line: string) => {
		const [reference, status] = cut(line, ' ') ?? [line, ''];
		const image = parseImage(reference);
		if (!image) return;
		activePull = undefined;
		if (status === 'Built') {
			markBuilt(reference);
			return;
		}
		composePulls.delete(image.full);
		failedImages.delete(image.full);
		if (status === 'Pulling') composePulls.add(image.full);
		else if (status === 'Pulled') pulledImages.set(image.full, image.repository);
		else if (status.startsWith('Error '))
			failedImages.set(image.full, status.slice('Error '.length).trim());
	};

	const applyLine = (raw: string) => {
		const line = raw.trim();
		if (line === '') return;
		if (line.startsWith('Container ')) {
			applyContainerLine(line.slice('Container '.length));
			return;
		}
		if (line.startsWith('Image ')) {
			applyImageLine(line.slice('Image '.length));
			return;
		}
		if (line.startsWith('Network ') || line.startsWith('Volume ')) {
			endImagePhase();
			return;
		}
		if (line.startsWith('WARNING: failed to pull ')) {
			activePull = undefined;
			return;
		}
		const built = cut(line, 'naming to ') ?? cut(line, 'Successfully tagged ');
		if (built) {
			markBuilt(built[1].split(' ')[0] ?? '');
			return;
		}
		if (line.startsWith('#')) {
			const step = cut(line, ' ');
			if (step && step[1].startsWith('[')) {
				activePull = undefined;
				isBuilding = true;
			}
			return;
		}
		if (line.startsWith('Step ')) {
			activePull = undefined;
			isBuilding = true;
			return;
		}
		if (applyPullStatus('', line)) return;
		const separator = line.lastIndexOf(': ');
		if (separator <= 0) return;
		const id = line.slice(0, separator);
		if (!id.includes(' ')) applyPullStatus(id, line.slice(separator + 2).trim());
	};

	const applyServiceEvent = (service: string, event: OperationStreamEvent) => {
		if (event.type === 'build' || event.log !== undefined || event.stream !== undefined) {
			activePull = undefined;
			if (event.phase === 'complete') {
				buildingServices.delete(service);
				builtServices.add(service);
			} else buildingServices.add(service);
			return;
		}
		const state = event.state?.trim().toLowerCase() ?? '';
		if (state === '') return;
		endImagePhase();
		if (state === 'removing') {
			containers.delete(service);
			return;
		}
		const health = event.health?.trim().toLowerCase();
		const previous = containers.get(service);
		const hasStarted =
			previous !== undefined &&
			(previous.exitCode !== undefined || startedPhases.has(previous.phase));
		const exitCode = state === 'exited' && hasStarted ? exitCodeFrom(event.status) : undefined;
		const phase: DeploymentServicePhase =
			state === 'running'
				? health === 'starting' || health === 'unhealthy'
					? 'checking'
					: 'running'
				: state === 'created'
					? 'created'
					: state === 'restarting'
						? 'starting'
						: exitCode === 0
							? 'finished'
							: 'waiting';
		track(service, { service, phase, exitCode });
	};

	const apply = (event: OperationStreamEvent) => {
		if (event.done === true || (event.phase === 'complete' && !event.service)) isDone = true;
		const service = event.service?.trim();
		if (service) {
			applyServiceEvent(service, event);
			return;
		}
		if (event.log !== undefined) {
			applyLine(event.log);
			return;
		}
		const status = event.status?.trim() ?? '';
		if (status !== '') applyPullStatus(event.id?.trim() ?? '', status, event.progressDetail);
	};

	const pendingImages = (images: ReadonlyMap<string, ImageKeys>): Set<string> => {
		const pending = new Set<string>();
		for (const image of images.values()) if (!pulledImages.has(image.full)) pending.add(image.full);
		return pending;
	};

	const liveImage = (
		service: PlannedService,
		images: ReadonlyMap<string, ImageKeys>,
		pending: ReadonlySet<string>
	): LiveService => {
		const image = images.get(service.name);
		const isBuilt = image
			? pulledImages.has(image.full)
			: builtNames.has(service.name.toLowerCase());
		if (builtServices.has(service.name) || (service.builds && isBuilt)) return { phase: 'ready' };
		if (buildingServices.has(service.name) || (isBuilding && service.builds))
			return { phase: 'building' };
		if (!image) return { phase: 'waiting' };
		const failure = failedImages.get(image.full);
		if (failure !== undefined) return { phase: 'failed', message: failure };
		if (pulledImages.has(image.full)) return { phase: kind === 'pull' ? 'pulled' : 'ready' };
		if (composePulls.has(image.full)) return { phase: 'pulling' };
		if (activePull) {
			const isActive =
				activePull.image === undefined
					? pending.size === 1 && pending.has(image.full)
					: activePull.image === image.repository;
			if (isActive) return pullDetail(activePull);
		}
		return { phase: 'waiting' };
	};

	const liveServices = (): { names: string[]; live: Map<string, LiveService> } => {
		const replicas = new Map<string, TrackedContainer[]>();
		for (const [name, container] of containers) {
			const service = serviceFor(name, container);
			if (service === undefined) continue;
			const known = replicas.get(service);
			if (known) known.push(container);
			else replicas.set(service, [container]);
		}
		const planned = (plan?.services ?? []).filter(
			(service) => kind !== 'pull' || (!service.builds && service.image !== undefined)
		);
		const names = plan ? planned.map((service) => service.name) : [...replicas.keys()];
		const images = plannedImages(planned);
		const pending = pendingImages(images);
		const plannedByName = new Map(planned.map((service) => [service.name, service]));
		const live = new Map<string, LiveService>();
		for (const name of names) {
			const group = replicas.get(name);
			const service = plannedByName.get(name);
			if (group) {
				const phase =
					replicaPrecedence.find((candidate) =>
						group.some((container) => container.phase === candidate)
					) ?? 'waiting';
				const message = group.find((container) => container.phase === phase)?.message;
				live.set(name, { phase, message });
			} else if (service) live.set(name, liveImage(service, images, pending));
		}
		return { names: names.sort(), live };
	};

	const failedServices = (message: string, live: ReadonlyMap<string, LiveService>): string[] => {
		const withPhase = (phases: readonly DeploymentServicePhase[]) =>
			[...live].filter(([, state]) => phases.includes(state.phase)).map(([name]) => name);

		const reported = withPhase(['failed']);
		if (reported.length > 0) return reported;

		const tokens = messageTokens(message);
		const mentioned = new Set<string>();
		for (const token of tokens) {
			const container = containers.get(token);
			const service = container ? serviceFor(token, container) : matchPlannedContainer(token, true);
			if (service !== undefined && live.has(service)) mentioned.add(service);
		}
		if (mentioned.size > 0) return [...mentioned];

		const named = tokens.filter(
			(token, index) =>
				live.has(token) && (tokens[index - 1] === 'service' || tokens[index - 1] === 'dependency')
		);
		if (named.length > 0) return [...new Set(named)];

		const byImage = (plan?.services ?? []).filter(
			(service) => live.has(service.name) && mentionsImage(tokens, service)
		);
		if (byImage.length > 0) return byImage.map((service) => service.name);

		const exited = [...containers]
			.filter(([, container]) => (container.exitCode ?? 0) !== 0)
			.map(([name, container]) => serviceFor(name, container))
			.filter((name): name is string => name !== undefined && live.has(name));
		if (exited.length > 0) return [...new Set(exited)];

		if (message.includes('not healthy after') || message.includes('timed out waiting')) {
			const checking = withPhase(['checking']);
			if (checking.length > 0) return checking;
			return withPhase(['starting']);
		}
		const pulling = withPhase(['pulling']);
		if (pulling.length > 0) return pulling;
		const building = withPhase(['building']);
		return building.length === 1 ? building : [];
	};

	const failureMessages = (
		failed: readonly string[],
		message: string,
		live: ReadonlyMap<string, LiveService>
	): Map<string, string | undefined> => {
		const messages = new Map<string, string | undefined>();
		const used = new Set<string>();
		const lines = nonEmptyLines(message);
		for (const name of failed) {
			const service = plan?.services.find((candidate) => candidate.name === name);
			const own =
				service && lines.length > 1
					? lines.filter((line) => mentionsImage(messageTokens(line), service)).join('\n')
					: '';
			const text =
				failed.length === 1 ? message : (live.get(name)?.message ?? (own === '' ? message : own));
			messages.set(name, used.has(text) ? undefined : text);
			used.add(text);
		}
		return messages;
	};

	const settledPhase = (
		state: LiveService,
		name: string,
		result: Outcome
	): DeploymentServicePhase => {
		const { phase } = state;
		switch (result.kind) {
			case 'success': {
				if (kind === 'pull') {
					if (settledPhases.has(phase)) return phase;
					return result.isConfirmed ? 'notPulled' : 'unknown';
				}
				const reconciled = runtime?.get(name);
				if (reconciled) return runtimePhase(reconciled.containers);
				if (result.isConfirmed && startedPhases.has(phase)) return 'running';
				if (phase === 'running' || phase === 'finished') return phase;
				return isReconciled ? 'unknown' : phase;
			}
			case 'failure':
				if (settledPhases.has(phase)) return phase;
				if (kind === 'pull') return phase === 'pulling' ? 'interrupted' : 'notPulled';
				return neverStartedPhases.has(phase) ? 'notStarted' : 'interrupted';
			case 'cancelled':
				return settledPhases.has(phase) ? phase : 'cancelled';
			case 'lost':
				return settledPhases.has(phase) ? phase : 'unknown';
		}
	};

	const compute = (): { rows: DeploymentService[]; message?: string } => {
		const { names, live } = liveServices();
		const result = outcome;
		if (!result)
			return { rows: names.map((name) => ({ name, ...(live.get(name) ?? { phase: 'waiting' }) })) };

		const failed = result.kind === 'failure' ? failedServices(result.message, live) : [];
		const messages =
			result.kind === 'failure' ? failureMessages(failed, result.message, live) : undefined;
		const rows = names.map((name): DeploymentService => {
			if (messages?.has(name)) return { name, phase: 'failed', message: messages.get(name) };
			const state = live.get(name) ?? { phase: 'waiting' };
			const phase = settledPhase(state, name, result);
			return phase === state.phase ? { name, ...state } : { name, phase };
		});
		if (failed.length > 0) {
			const isFailed = (row: DeploymentService) => row.phase === 'failed';
			rows.sort((a, b) => Number(isFailed(b)) - Number(isFailed(a)));
		}
		const message =
			result.kind === 'lost' || (result.kind === 'failure' && failed.length === 0)
				? result.message
				: undefined;
		return { rows, message };
	};

	const setPlan = (next: DeploymentPlan) => {
		plan = next;
		knownProjects = projectNamesFrom(next);
	};

	const reconcile = (next: DeploymentPlan | undefined) => {
		isReconciled = true;
		if (!next) return;
		setPlan(next);
		runtime = new Map(next.services.map((service) => [service.name, service]));
	};

	const succeed = () => {
		outcome = { kind: 'success', isConfirmed: isDone };
	};
	const fail = (message: string) => {
		outcome = { kind: 'failure', message };
	};
	const cancel = () => {
		outcome = { kind: 'cancelled' };
	};
	const lose = (message: string) => {
		outcome = { kind: 'lost', message };
	};

	const snapshot = (): DeploymentSnapshot => {
		const { rows, message } = compute();
		const previous = latest;
		const services: Record<string, DeploymentService> = {};
		let isUnchanged = rows.length === previous.order.length;
		for (const row of rows) {
			const known = previous.services[row.name];
			if (sameService(known, row)) services[row.name] = known;
			else {
				services[row.name] = row;
				isUnchanged = false;
			}
		}
		const isSameOrder =
			rows.length === previous.order.length &&
			rows.every((row, index) => previous.order[index] === row.name);
		if (isUnchanged && isSameOrder && message === previous.message) return previous;
		latest = {
			order: isSameOrder ? previous.order : rows.map((row) => row.name),
			services: isUnchanged ? previous.services : services,
			message
		};
		return latest;
	};

	return { apply, setPlan, reconcile, succeed, fail, cancel, lose, snapshot };
}
