import type { TablePreferences, UserPreferences } from '@/sdk/models/user/User';

export type AgentCardFieldID =
	| 'updates'
	| 'containers'
	| 'images'
	| 'risk'
	| 'volumes'
	| 'cpu'
	| 'memory'
	| 'disk'
	| 'temperature';

export type AgentCardField = { id: AgentCardFieldID; title: string };

export const agentCardTablePreferenceKey = 'dashboardEnvironments';

export const environmentCardFields: AgentCardField[] = [
	{ id: 'updates', title: 'Updates' },
	{ id: 'containers', title: 'Containers' },
	{ id: 'images', title: 'Images' },
	{ id: 'risk', title: 'Vulnerabilities' },
	{ id: 'cpu', title: 'CPU' },
	{ id: 'memory', title: 'Memory' },
	{ id: 'disk', title: 'Disk' },
	{ id: 'temperature', title: 'Temperature' }
];

export const hostRowFields: AgentCardField[] = [
	{ id: 'containers', title: 'Running' },
	{ id: 'images', title: 'Images' },
	{ id: 'volumes', title: 'Volumes' },
	{ id: 'disk', title: 'Disk' }
];

export function decodeHiddenFields(raw: string): string[] {
	if (raw === '') return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed.filter((item): item is string => typeof item === 'string')
			: [];
	} catch {
		return [];
	}
}

export function accountHiddenFields(preferences: UserPreferences | undefined): string[] {
	const hidden = preferences?.tablePreferences?.[agentCardTablePreferenceKey]?.hiddenColumns;
	return Array.isArray(hidden) ? hidden.filter((item) => typeof item === 'string') : [];
}

export function toggleHiddenField(hidden: readonly string[], id: AgentCardFieldID): string[] {
	return hidden.includes(id) ? hidden.filter((item) => item !== id) : [...hidden, id];
}

export function accountFieldsPatch(
	preferences: UserPreferences | undefined,
	hiddenColumns: string[]
): UserPreferences {
	const current: TablePreferences =
		preferences?.tablePreferences?.[agentCardTablePreferenceKey] ?? {};
	return {
		tablePreferences: { [agentCardTablePreferenceKey]: { ...current, hiddenColumns } }
	};
}
