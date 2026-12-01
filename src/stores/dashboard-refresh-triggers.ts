import { versionKey, type ResourceKind } from './resource-mutation-store';

const dashboardResourceKinds: readonly ResourceKind[] = [
	'containers',
	'images',
	'projects',
	'volumes',
	'networks'
];

export const dashboardChangeRefreshDelayMs = 1500;
export const dashboardPeriodicRefreshMs = 120_000;

export function changedDashboardEnvironments(
	previous: Readonly<Record<string, number>>,
	next: Readonly<Record<string, number>>,
	environmentIDs: readonly string[]
): string[] {
	if (previous === next) return [];
	return environmentIDs.filter((environmentID) =>
		dashboardResourceKinds.some((kind) => {
			const key = versionKey(kind, environmentID);
			return previous[key] !== next[key];
		})
	);
}
