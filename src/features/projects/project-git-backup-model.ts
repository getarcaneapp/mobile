import type { GitOpsSync, ProjectDetails } from '@/sdk';

export type ProjectGitBackupProps = { project: ProjectDetails; environmentID: string };
export type ProjectGitMode = 'backup' | 'bidirectional';

type ProjectOwnership = Pick<ProjectDetails, 'gitOpsManagedBy' | 'gitOpsSyncMode'>;

export function projectGitBackupTitle(
	project: ProjectOwnership
): 'Git Backup' | 'Git Sync' | undefined {
	if (!project.gitOpsManagedBy) return 'Git Backup';
	return project.gitOpsSyncMode === 'bidirectional' ? 'Git Sync' : undefined;
}

export function projectGitAccess(
	check: (permission: string) => boolean,
	v3: boolean,
	mode: ProjectGitMode
) {
	const allowed = (mode === 'backup' || v3) && check(`gitops:${mode}`);
	const read = allowed && check('gitops:read');
	const run = allowed && check('gitops:sync');
	return {
		read,
		run,
		create: allowed && check('gitops:create'),
		edit: allowed && check('gitops:update'),
		disconnect: allowed && check('gitops:delete'),
		resolve: read && (mode === 'backup' || run)
	};
}

export function projectGitSync(
	project: Pick<ProjectDetails, 'id' | 'gitOpsManagedBy' | 'gitOpsSyncMode'>,
	syncs: GitOpsSync[]
) {
	const title = projectGitBackupTitle(project);
	if (!title) return;
	return syncs.find(
		(sync) =>
			sync.projectId === project.id &&
			(sync.mode === 'backup' || sync.mode === 'bidirectional') &&
			(!project.gitOpsManagedBy ||
				(sync.mode === 'bidirectional' && sync.id === project.gitOpsManagedBy))
	);
}

function isEnvironmentFile(path: string): boolean {
	const lower = path.toLowerCase();
	return lower.endsWith('.env') || lower.split('/').some((part) => part.startsWith('.env.'));
}

export function projectGitPaths(text: string, mode: ProjectGitMode, existing: string[] = []) {
	const paths = [
		...new Set(
			text
				.split('\n')
				.map((path) => path.trim())
				.filter(Boolean)
		)
	];
	for (const path of paths) {
		if (
			path.includes('\\') ||
			path.split('/').some((part) => !part || part === '.' || part === '..')
		)
			throw new Error('Enter project-relative paths, one per line.');
		if (mode === 'bidirectional' && isEnvironmentFile(path) && !existing.includes(path))
			throw new Error('Environment files cannot be added to a two-way sync.');
	}
	return paths;
}
