import type { FormPickerOption } from '@/ui/components/form-fields.types';
import type {
	GlobalProjectBackupOption,
	GlobalProjectBackupPolicy,
	GlobalProjectSelectionMode,
	GlobalProjectVolume,
	UpdateGlobalProjectBackupPolicy
} from '@/sdk/models/project/GlobalProjectBackup';
import type { ProjectBackup, ProjectVolume } from '@/sdk/models/project/ProjectBackup';

const LOCAL_ENVIRONMENT_ID = '0';

export type ProjectScheduleDraft = {
	id: string;
	isNew: boolean;
	savedEnabled: boolean;
	enabled: boolean;
	schedule: string;
	retentionCount: number;
	stopContainers: boolean;
	localEnabled: boolean;
	s3Enabled: boolean;
	s3DestinationId: string;
	selectionMode: GlobalProjectSelectionMode;
	projectIds: string[];
	volumeSelectionMode: GlobalProjectSelectionMode;
	volumes: GlobalProjectVolume[];
	lastRun?: ProjectBackup;
};

export type ProjectScheduleTarget = 'projects' | 'volumes';

export const projectSelectionOptions: FormPickerOption<GlobalProjectSelectionMode>[] = [
	{ label: 'All projects', value: 'all' },
	{ label: 'Only selected', value: 'allowlist' },
	{ label: 'All except selected', value: 'blocklist' }
];

export const projectVolumeSelectionOptions: FormPickerOption<GlobalProjectSelectionMode>[] = [
	{ label: 'All volumes', value: 'all' },
	{ label: 'Only selected', value: 'allowlist' },
	{ label: 'All except selected', value: 'blocklist' }
];

export const ProjectScheduleDraft = {
	make(this: void, id: string, schedule: string): ProjectScheduleDraft {
		return {
			id,
			isNew: true,
			savedEnabled: false,
			enabled: true,
			schedule,
			retentionCount: 7,
			stopContainers: true,
			localEnabled: true,
			s3Enabled: false,
			s3DestinationId: '',
			selectionMode: 'all',
			projectIds: [],
			volumeSelectionMode: 'all',
			volumes: []
		};
	},
	fromPolicy(this: void, policy: GlobalProjectBackupPolicy): ProjectScheduleDraft {
		return {
			id: policy.id,
			isNew: false,
			savedEnabled: policy.enabled,
			enabled: policy.enabled,
			schedule: policy.schedule,
			retentionCount: policy.retentionCount,
			stopContainers: policy.stopContainers,
			localEnabled: policy.localEnabled,
			s3Enabled: policy.s3Enabled,
			s3DestinationId: policy.s3DestinationId ?? '',
			selectionMode: policy.selectionMode,
			projectIds: policy.projectIds,
			volumeSelectionMode: policy.volumeSelectionMode ?? 'all',
			volumes: policy.volumes,
			lastRun: policy.lastRun
		};
	},
	isValid(this: void, draft: ProjectScheduleDraft): boolean {
		return (
			draft.schedule.trim() !== '' &&
			draft.retentionCount >= 0 &&
			draft.retentionCount <= 3650 &&
			(draft.localEnabled || draft.s3Enabled) &&
			(!draft.s3Enabled || draft.s3DestinationId !== '')
		);
	},
	update(
		this: void,
		draft: ProjectScheduleDraft,
		supportsVolumeSelection: boolean
	): UpdateGlobalProjectBackupPolicy {
		const base: UpdateGlobalProjectBackupPolicy = {
			id: draft.isNew ? undefined : draft.id,
			enabled: draft.enabled,
			schedule: draft.schedule.trim(),
			retentionCount: draft.retentionCount,
			stopContainers: draft.stopContainers,
			localEnabled: draft.localEnabled,
			s3Enabled: draft.s3Enabled,
			s3DestinationId:
				draft.s3Enabled && draft.s3DestinationId !== '' ? draft.s3DestinationId : undefined,
			selectionMode: draft.selectionMode,
			projectIds: draft.selectionMode === 'all' ? [] : draft.projectIds
		};
		if (!supportsVolumeSelection) return base;
		return {
			...base,
			volumeSelectionMode: draft.volumeSelectionMode,
			volumes: draft.volumeSelectionMode === 'all' ? [] : draft.volumes
		};
	},
	canRun(this: void, draft: ProjectScheduleDraft): boolean {
		return !draft.isNew && draft.savedEnabled;
	}
} as const;

export function projectOptionKey(option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>) {
	return option.environmentId ? `${option.environmentId}:${option.id}` : option.id;
}

export function canonicalProjectKey(value: string): string {
	return value.includes(':') ? value : `${LOCAL_ENVIRONMENT_ID}:${value}`;
}

function sameEnvironment(a: string | undefined, b: string | undefined): boolean {
	return (a || LOCAL_ENVIRONMENT_ID) === (b || LOCAL_ENVIRONMENT_ID);
}

export function projectChecked(
	draft: Pick<ProjectScheduleDraft, 'projectIds'>,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>
): boolean {
	const key = canonicalProjectKey(projectOptionKey(option));
	return draft.projectIds.some((value) => canonicalProjectKey(value) === key);
}

export function toggleProject(
	draft: ProjectScheduleDraft,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>,
	checked: boolean
): ProjectScheduleDraft {
	const key = canonicalProjectKey(projectOptionKey(option));
	const rest = draft.projectIds.filter((value) => canonicalProjectKey(value) !== key);
	return { ...draft, projectIds: checked ? [...rest, projectOptionKey(option)].sort() : rest };
}

export function selects(mode: GlobalProjectSelectionMode, listed: boolean): boolean {
	if (mode === 'allowlist') return listed;
	if (mode === 'blocklist') return !listed;
	return true;
}

export function projectIncluded(
	draft: Pick<ProjectScheduleDraft, 'selectionMode' | 'projectIds'>,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>
): boolean {
	return selects(draft.selectionMode, projectChecked(draft, option));
}

function matchesVolume(
	entry: GlobalProjectVolume,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>,
	key: string
): boolean {
	return (
		entry.projectId === option.id &&
		entry.key === key &&
		sameEnvironment(entry.environmentId, option.environmentId)
	);
}

export function volumeChecked(
	draft: Pick<ProjectScheduleDraft, 'volumes'>,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>,
	key: string
): boolean {
	return draft.volumes.some((entry) => matchesVolume(entry, option, key));
}

function compareVolumes(a: GlobalProjectVolume, b: GlobalProjectVolume): number {
	return (
		(a.environmentId ?? '').localeCompare(b.environmentId ?? '') ||
		a.projectId.localeCompare(b.projectId) ||
		a.key.localeCompare(b.key)
	);
}

export function toggleVolume(
	draft: ProjectScheduleDraft,
	option: Pick<GlobalProjectBackupOption, 'environmentId' | 'id'>,
	key: string,
	checked: boolean
): ProjectScheduleDraft {
	const rest = draft.volumes.filter((entry) => !matchesVolume(entry, option, key));
	if (!checked) return { ...draft, volumes: rest };
	const added: GlobalProjectVolume = option.environmentId
		? { environmentId: option.environmentId, projectId: option.id, key }
		: { projectId: option.id, key };
	return { ...draft, volumes: [...rest, added].sort(compareVolumes) };
}

export function supportsVolumeSelection(
	policies: readonly Pick<GlobalProjectBackupPolicy, 'volumeSelectionMode'>[],
	options: readonly Pick<GlobalProjectBackupOption, 'volumes'>[]
): boolean {
	return (
		policies.some((policy) => policy.volumeSelectionMode !== undefined) ||
		options.some((option) => option.volumes.length > 0)
	);
}

export function projectTargetSubtitle(
	option: Pick<GlobalProjectBackupOption, 'environmentName' | 'available'>
): string {
	return [option.environmentName, option.available ? undefined : 'Unavailable']
		.filter((part) => part !== undefined && part !== '')
		.join(' · ');
}

export function volumeTargetSubtitle(
	choice: Pick<ProjectVolumeChoice, 'detail' | 'missing' | 'available'>
): string {
	return [
		choice.detail,
		choice.missing ? 'Not created yet' : undefined,
		choice.available ? undefined : 'No longer in the project'
	]
		.filter((part) => part !== undefined && part !== '')
		.join(' · ');
}

export function projectOptionTitle(option: Pick<GlobalProjectBackupOption, 'name' | 'id'>) {
	return option.name || option.id;
}

export function projectOptionGroupTitle(
	option: Pick<GlobalProjectBackupOption, 'environmentName' | 'name' | 'id'>
): string {
	const name = projectOptionTitle(option);
	return option.environmentName ? `${option.environmentName} · ${name}` : name;
}

export function filterProjectOptions<
	Option extends Pick<GlobalProjectBackupOption, 'environmentName' | 'name' | 'id'>
>(options: readonly Option[], search: string): Option[] {
	const term = search.trim().toLowerCase();
	if (term === '') return [...options];
	return options.filter((option) =>
		[option.name, option.id, option.environmentName].some((value) =>
			value?.toLowerCase().includes(term)
		)
	);
}

export type ProjectVolumeChoice = {
	id: string;
	key: string;
	detail?: string;
	missing: boolean;
	available: boolean;
};

export type ProjectVolumeGroup = {
	id: string;
	title: string;
	option: GlobalProjectBackupOption;
	items: ProjectVolumeChoice[];
};

function liveVolumeChoice(projectKey: string, volume: ProjectVolume): ProjectVolumeChoice {
	return {
		id: `${projectKey}/${volume.key}`,
		key: volume.key,
		detail: volume.name !== '' && volume.name !== volume.key ? volume.name : undefined,
		missing: volume.missing ?? false,
		available: true
	};
}

export function projectVolumeGroups(
	draft: Pick<ProjectScheduleDraft, 'selectionMode' | 'projectIds' | 'volumes'>,
	options: readonly GlobalProjectBackupOption[],
	search = ''
): ProjectVolumeGroup[] {
	const term = search.trim().toLowerCase();
	return options
		.filter((option) => projectIncluded(draft, option))
		.map((option) => {
			const projectKey = canonicalProjectKey(projectOptionKey(option));
			const title = projectOptionGroupTitle(option);
			const live = option.volumes.map((volume) => liveVolumeChoice(projectKey, volume));
			const saved = draft.volumes
				.filter(
					(entry) =>
						entry.projectId === option.id &&
						sameEnvironment(entry.environmentId, option.environmentId) &&
						!option.volumes.some((volume) => volume.key === entry.key)
				)
				.map((entry): ProjectVolumeChoice => ({
					id: `${projectKey}/${entry.key}`,
					key: entry.key,
					missing: false,
					available: false
				}));
			const groupMatches = term !== '' && title.toLowerCase().includes(term);
			const items = [...live, ...saved].filter(
				(item) =>
					term === '' ||
					groupMatches ||
					[item.key, item.detail].some((value) => value?.toLowerCase().includes(term))
			);
			return { id: projectKey, title, option, items };
		})
		.filter((group) => group.items.length > 0);
}

function countLabel(count: number, noun: string): string {
	return `${count} ${count === 1 ? noun : `${noun}s`}`;
}

export function projectSelectionSummary(
	draft: Pick<ProjectScheduleDraft, 'selectionMode' | 'projectIds'>
): string {
	const count = draft.selectionMode === 'all' ? 0 : draft.projectIds.length;
	if (draft.selectionMode === 'allowlist')
		return count === 0 ? 'None' : countLabel(count, 'project');
	if (draft.selectionMode === 'blocklist')
		return count === 0 ? 'All projects' : `All except ${countLabel(count, 'project')}`;
	return 'All projects';
}

export function volumeSelectionSummary(
	draft: Pick<ProjectScheduleDraft, 'volumeSelectionMode' | 'volumes'>
): string {
	const count = draft.volumeSelectionMode === 'all' ? 0 : draft.volumes.length;
	if (draft.volumeSelectionMode === 'allowlist')
		return count === 0 ? 'Files only' : countLabel(count, 'volume');
	if (draft.volumeSelectionMode === 'blocklist')
		return count === 0 ? 'All volumes' : `All except ${countLabel(count, 'volume')}`;
	return 'All volumes';
}
