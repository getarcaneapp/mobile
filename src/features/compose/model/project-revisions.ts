import type { ProjectDetails, UpdateProject } from '@/sdk/models/project/Project';
import type {
	ComposeSnapshot,
	ProjectRevision,
	ProjectRevisionDetail
} from '@/sdk/models/project/ProjectRevision';
import { lineDifference } from './project-draft-snapshot';

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' });
export function revisionTitle(revision: ProjectRevision) {
	const date = Date.parse(revision.createdAt);
	return Number.isFinite(date) ? dateFormat.format(date) : revision.createdAt;
}
export function revisionByline(revision: ProjectRevision) {
	const source =
		revision.source === 'image_update'
			? 'Image update'
			: revision.source === 'manual'
				? 'Manual edit'
				: revision.source === 'restore'
					? 'Restore'
					: revision.source;
	return [revision.createdBy, source, revision.id.slice(0, 8)].filter(Boolean).join(' · ');
}

export type HistoryProject = Pick<
	ProjectDetails,
	| 'composeHistoryLimit'
	| 'composeHash'
	| 'composeFileName'
	| 'overrideFileName'
	| 'overrideContent'
	| 'gitOpsManagedBy'
	| 'gitOpsSyncMode'
	| 'isArchived'
>;

export function supportsHistory(project: HistoryProject) {
	return project.composeHistoryLimit !== undefined;
}

export function canStageRevision(project: HistoryProject, revision: ProjectRevisionDetail) {
	return (
		supportsHistory(project) &&
		!!project.composeHash &&
		!!project.composeFileName &&
		!project.isArchived &&
		(!project.gitOpsManagedBy || project.gitOpsSyncMode === 'bidirectional') &&
		revision.restoreSupported &&
		!revision.multiFile &&
		revision.composeFileName === project.composeFileName &&
		!!revision.id &&
		(revision.overrideFileName !== undefined) === (revision.overrideContent !== undefined)
	);
}

export function restoreFields(
	project: HistoryProject,
	revision: ProjectRevisionDetail
): UpdateProject {
	if (!canStageRevision(project, revision))
		throw new Error('This revision cannot be restored to the current project.');
	return {
		expectedComposeHash: project.composeHash,
		restoreRevisionId: revision.id,
		...(revision.overrideContent !== undefined
			? { overrideContent: revision.overrideContent }
			: project.overrideFileName
				? { removeOverride: true }
				: {})
	};
}

export type RevisionLine = { kind: 'file' | 'added' | 'removed' | 'context'; text: string };
export function revisionDiff(before: ComposeSnapshot, after: ComposeSnapshot): RevisionLine[] {
	const lines: RevisionLine[] = [];
	function file(
		oldName: string | undefined,
		newName: string | undefined,
		oldText: string | undefined,
		newText: string | undefined
	) {
		if (oldName === newName && oldText === newText) return;
		lines.push({
			kind: 'file',
			text:
				oldName && newName && oldName !== newName
					? `${oldName} → ${newName}`
					: (newName ?? oldName ?? 'Override')
		});
		const left = oldText?.split('\n') ?? [];
		const right = newText?.split('\n') ?? [];
		const change = lineDifference(left, right);
		const removed = new Set(change.removed);
		const inserted = new Set(change.inserted);
		let i = 0,
			j = 0;
		while (i < left.length || j < right.length) {
			if (removed.has(i)) lines.push({ kind: 'removed', text: `- ${left[i++]}` });
			else if (inserted.has(j)) lines.push({ kind: 'added', text: `+ ${right[j++]}` });
			else {
				lines.push({ kind: 'context', text: `  ${left[i++]}` });
				j++;
			}
		}
	}
	file(before.composeFileName, after.composeFileName, before.composeContent, after.composeContent);
	file(
		before.overrideFileName,
		after.overrideFileName,
		before.overrideContent,
		after.overrideContent
	);
	return lines;
}
