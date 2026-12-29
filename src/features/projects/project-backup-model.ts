import type { CreateProjectBackupRequest } from '@/sdk/models/project/ProjectBackup';
import type { FormPickerOption } from '@/ui/components/form-fields.types';
import {
	isAsciiAlphanumeric,
	replaceRuns,
	trimEndCharacters,
	trimStartCharacters
} from '@/core/text';
import type { UpdateBackupPolicy } from '@/sdk/models/backup/UpdateBackupPolicy';
import type {
	ProjectBackup,
	ProjectBackupPolicy,
	ProjectBackupVolume,
	ProjectVolume,
	UpdateProjectBackupPolicy
} from '@/sdk/models/project/ProjectBackup';

export type VolumeChecklistPurpose = 'backup' | 'export';

export type VolumeOverrides = Readonly<Record<string, boolean>>;

export const ProjectBackupPageSize = 50;

const volumeNotes: Record<
	VolumeChecklistPurpose,
	{ backupStore: string; missing: string; driverOpts: string; external: string }
> = {
	backup: {
		backupStore: "Holds Arcane's backups, so its data is not backed up.",
		missing: 'Not created yet, so it has no data to back up.',
		driverOpts: 'Keeps its data outside Docker, so its data is not backed up.',
		external: 'External volume that keeps its data outside Docker, so its data is not backed up.'
	},
	export: {
		backupStore: "Holds Arcane's backups, so its data is not exported.",
		missing: 'Not created yet, so it has no data to export.',
		driverOpts: 'Keeps its data outside Docker, so its data is not exported.',
		external: 'External volume that keeps its data outside Docker, so its data is not exported.'
	}
};

export function projectVolumeNote(
	volume: ProjectVolume,
	purpose?: VolumeChecklistPurpose
): string | undefined {
	if (purpose) {
		const notes = volumeNotes[purpose];
		if (volume.backupStore) return notes.backupStore;
		if (volume.missing) return notes.missing;
		if (volume.kind === 'driverOpts') return notes.driverOpts;
		if (volume.kind === 'external' && !volume.included) return notes.external;
	}
	if (volume.inUse) return 'Mounted by another running container, so the copy may be inconsistent.';
	return undefined;
}

export function projectVolumeSelectable(volume: ProjectVolume): boolean {
	return volume.kind === 'bind' ? !volume.missing && !volume.backupStore : volume.included;
}

function projectVolumeDefault(volume: ProjectVolume): boolean {
	return volume.included && volume.kind !== 'bind';
}

export function projectVolumeChecked(
	volume: ProjectVolume,
	overrides: VolumeOverrides,
	selectable: (volume: ProjectVolume) => boolean = projectVolumeSelectable,
	checkedByDefault: (volume: ProjectVolume) => boolean = projectVolumeDefault
): boolean {
	return selectable(volume) && (overrides[volume.key] ?? checkedByDefault(volume));
}

export function selectedProjectVolumeKeys(
	volumes: readonly ProjectVolume[],
	overrides: VolumeOverrides,
	selectable: (volume: ProjectVolume) => boolean = projectVolumeSelectable,
	checkedByDefault?: (volume: ProjectVolume) => boolean
): string[] {
	return volumes
		.filter((volume) => projectVolumeChecked(volume, overrides, selectable, checkedByDefault))
		.map((volume) => volume.key);
}

export function restorableProjectVolumes(
	volumes: readonly ProjectBackupVolume[],
	asNew = false
): ProjectVolume[] {
	return volumes
		.filter((volume) => volume.included && (!asNew || volume.kind !== 'bind'))
		.map((volume) => ({
			key: volume.key,
			name: volume.name,
			kind: volume.kind ?? 'named',
			included: true
		}));
}

export function projectBackupVolumesSummary(backup: Pick<ProjectBackup, 'volumes'>): string {
	const keys = backup.volumes
		.filter((volume) => volume.included)
		.map((volume) => (volume.kind === 'bind' ? `Bind: ${volume.key}` : volume.key));
	return keys.length > 0 ? keys.join(', ') : 'Files only';
}

function titleCase(value: string): string {
	return value === '' ? value : value.charAt(0).toUpperCase() + value.slice(1);
}

export function projectBackupStatusTitle(status: string): string {
	return titleCase(status === '' ? 'unknown' : status);
}

export function projectBackupDestinationTitle(
	backup: Pick<ProjectBackup, 'destination' | 's3DestinationName'>
): string {
	const base =
		backup.destination === 'local_s3'
			? 'Local and S3'
			: backup.destination === 's3'
				? 'S3'
				: 'Local';
	return backup.s3DestinationName && backup.destination !== 'local'
		? `${base} · ${backup.s3DestinationName}`
		: base;
}

export function projectBackupTriggerTitle(trigger: string): string {
	switch (trigger) {
		case 'manual':
			return 'Manual';
		case 'scheduled':
			return 'Scheduled';
		case 'discovered':
			return 'Discovered';
		case 'safety':
			return 'Safety';
		case '':
			return '';
		default:
			return titleCase(trigger.replaceAll('_', ' '));
	}
}

export function projectBackupDetails(backup: ProjectBackup, sizeText: string): string {
	return [
		projectBackupStatusTitle(backup.status),
		projectBackupTriggerTitle(backup.trigger),
		projectBackupDestinationTitle(backup),
		backup.status === 'succeeded' ? sizeText : ''
	]
		.filter((part) => part !== '')
		.join(' · ');
}

export const projectBackupIsUsable = (backup: Pick<ProjectBackup, 'status'>) =>
	backup.status === 'succeeded';

export function projectBackupsRefreshCount(backups: readonly Pick<ProjectBackup, 'status'>[]) {
	let last = -1;
	backups.forEach((backup, index) => {
		if (backup.status === 'running') last = index;
	});
	if (last < 0) return 0;
	return (Math.floor(last / ProjectBackupPageSize) + 1) * ProjectBackupPageSize;
}

export function mergeRefreshedProjectBackups<T extends { id: string }>(
	existing: readonly T[],
	fetched: readonly T[],
	requested: number
): T[] {
	if (fetched.length < requested) return [...fetched];
	const ids = new Set(fetched.map((backup) => backup.id));
	const lastID = fetched.at(-1)?.id;
	const lastIndex = existing.findIndex((backup) => backup.id === lastID);
	const tailStart = lastIndex < 0 ? requested : lastIndex + 1;
	return [...fetched, ...existing.slice(tailStart).filter((backup) => !ids.has(backup.id))];
}

export type ProjectBackupStorage = 'local' | 's3' | 'local_s3';

export const projectBackupStorageOptions = (
	s3: boolean
): FormPickerOption<NonNullable<CreateProjectBackupRequest['destination']>>[] => [
	{ label: 'Local', value: 'local' as const },
	...(s3
		? [
				{ label: 'S3', value: 's3' as const },
				{ label: 'Local and S3', value: 'local_s3' as const }
			]
		: [])
];

export type ProjectBackupPolicyDraft = {
	id: string;
	isNew: boolean;
	enabled: boolean;
	schedule: string;
	retentionCount: number;
	stopContainers: boolean;
	localEnabled: boolean;
	s3Enabled: boolean;
	s3DestinationId: string;
	volumes?: string[];
	s3DestinationName?: string;
	lastRun?: ProjectBackup;
};

export const ProjectBackupPolicyDraft = {
	make(this: void, id: string, schedule: string): ProjectBackupPolicyDraft {
		return {
			id,
			isNew: true,
			enabled: true,
			schedule,
			retentionCount: 7,
			stopContainers: true,
			localEnabled: true,
			s3Enabled: false,
			s3DestinationId: ''
		};
	},
	fromPolicy(this: void, policy: ProjectBackupPolicy): ProjectBackupPolicyDraft {
		return {
			id: policy.id,
			isNew: false,
			enabled: policy.enabled,
			schedule: policy.schedule,
			retentionCount: policy.retentionCount,
			stopContainers: policy.stopContainers,
			localEnabled: policy.localEnabled,
			s3Enabled: policy.s3Enabled,
			s3DestinationId: policy.s3DestinationId ?? '',
			volumes: policy.volumes,
			s3DestinationName: policy.s3DestinationName,
			lastRun: policy.lastRun
		};
	},
	isValid(this: void, draft: ProjectBackupPolicyDraft): boolean {
		return (
			draft.schedule.trim() !== '' &&
			draft.retentionCount >= 0 &&
			draft.retentionCount <= 3650 &&
			(draft.localEnabled || draft.s3Enabled) &&
			(!draft.s3Enabled || draft.s3DestinationId !== '')
		);
	},
	update(this: void, draft: ProjectBackupPolicyDraft): UpdateProjectBackupPolicy {
		const base: UpdateBackupPolicy = {
			id: draft.isNew ? undefined : draft.id,
			enabled: draft.enabled,
			schedule: draft.schedule.trim(),
			retentionCount: draft.retentionCount,
			stopContainers: draft.stopContainers,
			localEnabled: draft.localEnabled,
			s3Enabled: draft.s3Enabled,
			s3DestinationId:
				draft.s3Enabled && draft.s3DestinationId !== '' ? draft.s3DestinationId : undefined
		};
		return draft.volumes === undefined ? base : { ...base, volumes: draft.volumes };
	},
	volumeChecked(this: void, draft: ProjectBackupPolicyDraft, volume: ProjectVolume): boolean {
		if (!projectVolumeSelectable(volume)) return false;
		return draft.volumes === undefined
			? projectVolumeDefault(volume)
			: draft.volumes.includes(volume.key);
	},
	toggleVolume(
		this: void,
		draft: ProjectBackupPolicyDraft,
		volumes: readonly ProjectVolume[],
		key: string,
		checked: boolean
	): ProjectBackupPolicyDraft {
		const current = volumes
			.filter((volume) => ProjectBackupPolicyDraft.volumeChecked(draft, volume))
			.map((volume) => volume.key)
			.filter((existing) => existing !== key);
		return { ...draft, volumes: checked ? [...current, key] : current };
	},
	followsProject(this: void, draft: ProjectBackupPolicyDraft): boolean {
		return draft.volumes === undefined;
	}
} as const;

export function projectPolicySummary(policy: ProjectBackupPolicyDraft): string {
	const storage =
		policy.localEnabled && policy.s3Enabled ? 'Local and S3' : policy.s3Enabled ? 'S3' : 'Local';
	const retention = policy.retentionCount === 0 ? 'Keep all' : `Keep ${policy.retentionCount}`;
	return [policy.enabled ? policy.schedule : 'Disabled', storage, retention].join(' · ');
}

const archiveExtensions = ['.arcane.tar.gz', '.tar.gz', '.tgz'];

const withoutUnsafeCharacters = (value: string) =>
	replaceRuns(
		value,
		(character) => !isAsciiAlphanumeric(character) && !'_.-'.includes(character),
		() => '-'
	);

export function projectNameFromArchive(fileName: string): string {
	const base = fileName.split('/').pop() ?? fileName;
	const lower = base.toLowerCase();
	const extension = archiveExtensions.find((ext) => lower.endsWith(ext));
	const stem = extension ? base.slice(0, base.length - extension.length) : base;
	return trimEndCharacters(
		trimStartCharacters(withoutUnsafeCharacters(stem), '_.-'),
		'-'
	).toLowerCase();
}

export function isProjectArchiveName(fileName: string): boolean {
	const lower = fileName.toLowerCase();
	return archiveExtensions.some((ext) => lower.endsWith(ext));
}

export function exportedArchiveFileName(sessionFileName: string, projectName: string): string {
	const trimmed = sessionFileName.trim().split('/').pop() ?? '';
	if (trimmed !== '' && isProjectArchiveName(trimmed)) return trimmed;
	const safe = withoutUnsafeCharacters(projectName) || 'project';
	return `${safe}.arcane.tar.gz`;
}

export const restoreAsNewCheckedByDefault = (volume: ProjectVolume) =>
	projectVolumeDefault(volume) && volume.kind !== 'external';

export function restoreAsNewSharesExternalVolumes(
	volumes: readonly ProjectBackupVolume[],
	selectedKeys: readonly string[]
): boolean {
	return volumes.some(
		(volume) =>
			volume.kind === 'bind' || (volume.kind === 'external' && !selectedKeys.includes(volume.key))
	);
}

export const restoredProjectName = (projectName: string) => `${projectName}-restored`;
