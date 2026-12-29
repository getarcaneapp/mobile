import { isAsciiAlphanumeric, trimStartCharacters } from '@/core/text';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { ProjectDetails } from '@/sdk/models/project/Project';

export const composeProjectLabel = 'com.docker.compose.project';
export const swarmStackLabel = 'com.docker.stack.namespace';

export type ImageUsageKind = 'project' | 'stack';

export type ImageUsageGroup = {
	key: string;
	kind: ImageUsageKind;
	name: string;
	containers: ContainerSummary[];
};

export function imageUsageGroups(containers: readonly ContainerSummary[]): ImageUsageGroup[] {
	const groups = new Map<string, ImageUsageGroup>();
	for (const container of containers) {
		const project = container.labels?.[composeProjectLabel]?.trim();
		const stack = container.labels?.[swarmStackLabel]?.trim();
		const name = project || stack;
		if (!name) continue;
		const kind: ImageUsageKind = project ? 'project' : 'stack';
		const key = `${kind}:${name}`;
		const group = groups.get(key);
		if (group) group.containers.push(container);
		else groups.set(key, { key, kind, name, containers: [container] });
	}
	return [...groups.values()].sort(
		(a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind)
	);
}

const isComposeNameCharacter = (character: string) =>
	isAsciiAlphanumeric(character) || '_-'.includes(character);

export function normalizeComposeName(value: string) {
	const lowercase = value.trim().toLowerCase();
	const normalized = trimStartCharacters(
		Array.from(lowercase).filter(isComposeNameCharacter).join(''),
		'_-'
	);
	return normalized || lowercase;
}

const composeName = (project: Pick<ProjectDetails, 'name' | 'dirName'>) =>
	normalizeComposeName(project.dirName ?? '') || project.name.trim().toLowerCase();

export function resolveUsageProject(
	group: Pick<ImageUsageGroup, 'name' | 'containers'>,
	projects: readonly ProjectDetails[]
): ProjectDetails | undefined {
	const containerIDs = new Set(group.containers.map((container) => container.id));
	const runtime = projects.filter((project) =>
		(project.runtimeServices ?? []).some(
			(service) => service.containerId !== undefined && containerIDs.has(service.containerId)
		)
	);
	if (runtime.length > 1) return undefined;
	if (runtime.length === 1) return runtime[0];
	const name = group.name.trim().toLowerCase();
	const byName = projects.filter(
		(project) => project.name.trim().toLowerCase() === name || composeName(project) === name
	);
	return byName.length === 1 ? byName[0] : undefined;
}

export function imageUsageSubtitle(group: ImageUsageGroup, registered: boolean | undefined) {
	const count = group.containers.length;
	const parts = [
		group.kind === 'project' ? 'Project' : 'Swarm Stack',
		`${count} container${count === 1 ? '' : 's'}`
	];
	if (registered === false) parts.push('Not registered in Arcane');
	return parts.join(' · ');
}
