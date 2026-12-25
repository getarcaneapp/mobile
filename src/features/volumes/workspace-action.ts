import type { VolumeWorkspaceOperation } from '@/sdk/models/volume/VolumeWorkspace';

const workspaceActions = [
	'create_file',
	'create_folder',
	'rename',
	'move'
] as const satisfies readonly VolumeWorkspaceOperation[];

export type WorkspaceAction = (typeof workspaceActions)[number];

export function workspaceActionParam(value: string | undefined): WorkspaceAction {
	return workspaceActions.find((action) => action === value) ?? 'create_file';
}
