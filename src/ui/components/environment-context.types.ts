import { capitalizedWords } from '@/core/title-case';

export type PickerEnvironment = {
	id: string;
	displayName: string;
	apiUrl: string;
	status: string;
	enabled: boolean;
};

export type EnvironmentContextPickerProps = {
	environments: PickerEnvironment[];
	activeEnvironmentID: string;
	onSelect: (environment: PickerEnvironment) => void;
	onCancel: () => void;
};

export function selectableEnvironments(
	environments: PickerEnvironment[],
	activeEnvironmentID: string
) {
	return environments
		.filter((e) => e.enabled || e.id === activeEnvironmentID)
		.sort((a, b) =>
			a.displayName.localeCompare(b.displayName, undefined, { numeric: true, sensitivity: 'base' })
		);
}

export function filterEnvironments(environments: PickerEnvironment[], search: string) {
	const query = search.trim().toLocaleLowerCase();
	if (!query) return environments;
	return environments.filter(
		(e) =>
			e.displayName.toLocaleLowerCase().includes(query) ||
			e.apiUrl.toLocaleLowerCase().includes(query)
	);
}

export const quickSwitchLimit = 8;

export function recordRecentEnvironment(
	recent: readonly string[],
	environmentID: string,
	limit = quickSwitchLimit
): string[] {
	return [environmentID, ...recent.filter((id) => id !== environmentID)].slice(0, limit);
}

export function quickSwitchEnvironments(
	environments: PickerEnvironment[],
	activeEnvironmentID: string,
	recentIDs: readonly string[] = [],
	limit = quickSwitchLimit
): { items: PickerEnvironment[]; hasMore: boolean } {
	const selectable = selectableEnvironments(environments, activeEnvironmentID);
	const byID = new Map(selectable.map((environment) => [environment.id, environment]));
	const ordered: PickerEnvironment[] = [];
	const seen = new Set<string>();
	const push = (id: string) => {
		if (seen.has(id)) return;
		const environment = byID.get(id);
		if (!environment) return;
		seen.add(id);
		ordered.push(environment);
	};
	push(activeEnvironmentID);
	for (const id of recentIDs) push(id);
	for (const environment of selectable) push(environment.id);
	return {
		items: ordered.slice(0, limit),
		hasMore: ordered.length > limit
	};
}

export function environmentStatusLabel(status: string): string | undefined {
	const trimmed = status.trim();
	return trimmed ? capitalizedWords(trimmed) : undefined;
}

export function environmentSubtitle({
	allEnvironmentsPreview,
	active,
	activeEnvironmentName
}: {
	allEnvironmentsPreview: boolean;
	active?: PickerEnvironment;
	activeEnvironmentName: string;
}) {
	if (allEnvironmentsPreview) return 'All Agents · Preview';
	if (!active) return activeEnvironmentName;
	const status = environmentStatusLabel(active.status);
	return status ? `${active.displayName}, ${status}` : active.displayName;
}

export type EnvironmentSwitcherButtonProps = {
	environments: PickerEnvironment[];
	activeEnvironmentID: string;
	activeEnvironmentName: string;
	allEnvironmentsPreview: boolean;
	recentEnvironmentIDs?: readonly string[];
	onSelect?: (environment: PickerEnvironment) => void;
	onPress: () => void;
	placement?: 'left' | 'right';
};
