import type { ProjectVolume } from '@/sdk/models/project/ProjectBackup';

export type ProjectVolumeChecklistProps = {
	volumes: readonly ProjectVolume[];
	isChecked: (volume: ProjectVolume) => boolean;
	isSelectable?: (volume: ProjectVolume) => boolean;
	onChange: (volume: ProjectVolume, checked: boolean) => void;
	note?: (volume: ProjectVolume) => string | undefined;
	disabled?: boolean;
};

export function projectVolumeSubtitle(
	volume: ProjectVolume,
	note: ((volume: ProjectVolume) => string | undefined) | undefined
): string {
	return [
		volume.kind === 'bind' ? 'Host bind mount' : undefined,
		volume.name === volume.key ? undefined : volume.name,
		note?.(volume)
	]
		.filter((part) => part !== undefined && part !== '')
		.join('\n');
}
