import { parseArcaneDate } from '@/sdk/models/base/date';
import type { UpdatedResource, UpdaterOverview } from '@/sdk/models/updater/Updater';

import { relativeNamed } from './updates-logic';

export const OverviewRanges = [
	{ value: 30, title: '30 days' },
	{ value: 90, title: '90 days' }
] as const;

export type OverviewRange = (typeof OverviewRanges)[number]['value'];

export type OverviewBar = { date: string; updated: number; failed: number };

const dayMs = 86_400_000;

function utcDay(ms: number) {
	return new Date(ms).toISOString().slice(0, 10);
}

export function overviewBars(
	overview: Pick<UpdaterOverview, 'trend'>,
	days: number,
	now = Date.now()
): OverviewBar[] {
	const byDate = new Map(overview.trend.map((point) => [point.date, point]));
	const today = Math.floor(now / dayMs) * dayMs;
	return Array.from({ length: Math.max(1, days) }, (_, index) => {
		const date = utcDay(today - (days - 1 - index) * dayMs);
		const point = byDate.get(date);
		return { date, updated: point?.updated ?? 0, failed: point?.failed ?? 0 };
	});
}

export function overviewPeak(bars: readonly OverviewBar[]) {
	return Math.max(1, ...bars.map((bar) => bar.updated + bar.failed));
}

export function overviewHasActivity(overview: UpdaterOverview) {
	const { updated, failed, blocked } = overview.totals;
	return updated + failed + blocked > 0;
}

export type OverviewStat = { id: string; label: string; value: number };

export function overviewStats(overview: UpdaterOverview): OverviewStat[] {
	const { totals } = overview;
	return [
		{ id: 'updated', label: 'Updates Applied', value: totals.updated },
		{ id: 'containers', label: 'Containers Updated', value: totals.containers },
		...(overview.projectsUnavailable
			? []
			: [{ id: 'projects', label: 'Projects Updated', value: totals.projects }]),
		{ id: 'failed', label: 'Failed', value: totals.failed },
		{ id: 'blocked', label: 'Blocked', value: totals.blocked }
	];
}

export function overviewChartAccessibility(overview: UpdaterOverview, days: number) {
	const { updated, failed } = overview.totals;
	return `${updated} updated and ${failed} failed in the last ${days} days`;
}

export function updatedResourceSubtitle(resource: UpdatedResource, now = Date.now()) {
	const updatedAt = parseArcaneDate(resource.lastUpdatedAt);
	const when = updatedAt ? `Last updated ${relativeNamed(updatedAt.getTime(), now)}` : undefined;
	return [resource.project, when].filter((part) => part !== undefined && part !== '').join(' · ');
}

export function updatedResourceKey(resource: UpdatedResource) {
	return `${resource.project ?? ''}/${resource.name}`;
}
