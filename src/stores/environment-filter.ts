export const noEnvironmentFilter: readonly string[] = [];

export function shownEnvironments<Environment extends { id: string }>(
	enabled: readonly Environment[],
	filter: readonly string[]
): Environment[] {
	if (filter.length === 0) return [...enabled];
	const picked = enabled.filter((environment) => filter.includes(environment.id));
	return picked.length === 0 ? [...enabled] : picked;
}

export function normalizedEnvironmentFilter(
	enabledIDs: readonly string[],
	ids: readonly string[]
): string[] {
	const picked = enabledIDs.filter((id) => ids.includes(id));
	return picked.length === enabledIDs.length ? [] : picked;
}

export function toggledEnvironmentFilter(filter: readonly string[], id: string): string[] {
	return filter.includes(id) ? filter.filter((value) => value !== id) : [...filter, id];
}

export function parsedEnvironmentFilters(stored: unknown): Record<string, readonly string[]> {
	if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
	const result: Record<string, readonly string[]> = {};
	for (const [origin, ids] of Object.entries(stored)) {
		if (Array.isArray(ids) && ids.length > 0 && ids.every((id) => typeof id === 'string'))
			result[origin] = ids as string[];
	}
	return result;
}
