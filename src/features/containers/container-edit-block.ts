import { normalizeComposeName } from '@/features/images/image-usage';
import type { ContainerEditConfig } from '@/sdk/models/container/ContainerEditing';
import type { ProjectDetails } from '@/sdk/models/project/Project';

export type ContainerEditBlock =
	| { kind: 'project'; composeProject: string | undefined }
	| { kind: 'arcane' };

export type OwningProjectLookup =
	| { kind: 'loading' }
	| { kind: 'found'; project: ProjectDetails }
	| { kind: 'missing' }
	| { kind: 'ambiguous' }
	| { kind: 'failed'; message: string };

export function containerEditBlock(
	config: Pick<ContainerEditConfig, 'isCompose' | 'composeProject' | 'editDisabled'>
): ContainerEditBlock | undefined {
	if (config.isCompose === true)
		return { kind: 'project', composeProject: config.composeProject?.trim() || undefined };
	return config.editDisabled === true ? { kind: 'arcane' } : undefined;
}

export function matchOwningProject(
	containerID: string,
	composeProject: string,
	projects: readonly ProjectDetails[]
): OwningProjectLookup {
	const byContainer = projects.filter((project) =>
		(project.runtimeServices ?? []).some((service) => service.containerId === containerID)
	);
	const name = composeProject.trim();
	const matches =
		byContainer.length > 0
			? byContainer
			: projects.filter(
					(project) =>
						project.composeName?.trim() === name || normalizeComposeName(project.name) === name
				);
	const [project] = matches;
	if (project === undefined) return { kind: 'missing' };
	return matches.length === 1 ? { kind: 'found', project } : { kind: 'ambiguous' };
}

export function containerEditBlockMessage(
	block: ContainerEditBlock,
	canBrowseProjects: boolean,
	lookup: OwningProjectLookup
): string {
	if (block.kind === 'arcane')
		return 'Arcane is running in this container, so it cannot be edited here.';
	const name = block.composeProject;
	if (name === undefined) return 'Edit this container through its owning project.';
	if (!canBrowseProjects)
		return `Edit this container through its owning project, ${name}. You do not have permission to open projects.`;
	switch (lookup.kind) {
		case 'missing':
			return `This container belongs to ${name}, but no project with that name was found in this environment. If it was started outside Arcane, edit it there.`;
		case 'ambiguous':
			return `This container belongs to ${name}, but more than one project matches. Open the right one from Projects.`;
		case 'failed':
			return `Could not look up the owning project, ${name}. ${lookup.message}`;
		case 'loading':
		case 'found':
			return 'Edit this container through its owning project.';
	}
}
