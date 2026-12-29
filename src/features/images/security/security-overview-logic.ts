import { dayTimestamp, formatShortDay } from '@/core/date-formatting';
import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import type { VulnerabilitySeveritySummary } from '@/sdk/models/vulnerability/Vulnerability';
import type {
	VulnerabilityRiskDrivers,
	VulnerabilityRiskExposure,
	VulnerabilityRiskOverview
} from '@/sdk/types/VulnerabilityRiskOverview';
import { systemColors, type SystemColorName } from '@/theme/colors';
import type { ChartPoint, ChartZone } from '@/ui/charts/chart-math';
import type { BarSegment } from '@/ui/charts/segmented-bar.types';
import { severitySegments } from '@/ui/components/severity-bar.types';

import {
	capitalized,
	riskBandColor,
	severityColor,
	severityDisplayLabel,
	severityFromRaw,
	type VulnerabilitySeverity
} from './vulnerability-model';

const dayMs = 86_400_000;

export const riskDomain = [0, 100] as const;

export const collapsedFindingCount = 5;

export const TrendRanges = [
	{ value: 30, title: '30 Days' },
	{ value: 90, title: '90 Days' }
] as const;

export type TrendRange = (typeof TrendRanges)[number]['value'];

export type FindingRank = 'risk' | 'prevalence';

export const FindingRanks: { value: FindingRank; title: string }[] = [
	{ value: 'risk', title: 'Risk' },
	{ value: 'prevalence', title: 'Prevalence' }
];

const riskBands = [
	{ band: 'critical', low: 90, high: 100 },
	{ band: 'high', low: 70, high: 90 },
	{ band: 'medium', low: 40, high: 70 },
	{ band: 'low', low: 0, high: 40 }
] as const;

export function riskZones(): ChartZone[] {
	return riskBands.map(({ band, low, high }) => ({
		low,
		high,
		label: capitalized(band),
		tint: riskBandColor(band)
	}));
}

export function riskBandForScore(score: number): string {
	if (score <= 0) return 'none';
	return riskBands.find((entry) => score >= entry.low)?.band ?? 'none';
}

export function overviewPresentation(overview: VulnerabilityRiskOverview) {
	const scoreUnavailable = overview.scoreStatus === 'unavailable';
	const scoreTarget = scoreUnavailable ? 0 : Math.min(Math.max(overview.riskScore, 0), 100);
	const scoreColor = scoreUnavailable ? undefined : riskBandColor(overview.riskBand);
	const bandLabel = scoreUnavailable ? 'Unavailable' : capitalized(overview.riskBand);
	const threatDataAvailable =
		overview.threatIntel.enabled && overview.threatIntel.lastSyncedAt !== undefined;
	const change =
		overview.delta7d === undefined ? undefined : deltaPresentation(overview.delta7d).spoken;
	const accessibility = scoreUnavailable
		? 'Patch priority unavailable'
		: [`Patch priority ${overview.riskScore} out of 100, ${bandLabel}`, change]
				.filter((part) => part !== undefined)
				.join(', ');

	let driversFooter: string | undefined;
	if (!overview.threatIntel.enabled) driversFooter = 'Threat intelligence is disabled.';
	else if (overview.threatIntel.lastSyncedAt === undefined)
		driversFooter = 'Threat intelligence has not synced yet.';
	else if (overview.threatIntel.stale) driversFooter = 'Threat intelligence is out of date.';

	return {
		scoreUnavailable,
		scoreTarget,
		scoreColor,
		bandLabel,
		threatDataAvailable,
		accessibility,
		driversFooter
	};
}

export type ChangePresentation = {
	systemImage: string;
	color: string;
	amount: string;
	spoken: string;
};

export function deltaPresentation(delta: number) {
	const amount = `${Math.abs(delta)} in 7 days`;
	return {
		title: delta === 0 ? 'No change in 7 days' : amount,
		spoken: delta === 0 ? 'no change in 7 days' : `${delta > 0 ? 'up' : 'down'} ${amount}`,
		systemImage: delta > 0 ? 'arrow.up.right' : delta < 0 ? 'arrow.down.right' : 'minus',
		color: delta > 0 ? systemColors.orange : delta < 0 ? systemColors.green : systemColors.gray
	};
}

export function driverChange(
	count: number,
	previous: number | undefined
): ChangePresentation | undefined {
	if (previous === undefined || count === previous) return undefined;
	const isUp = count > previous;
	const amount = formatCount(Math.abs(count - previous));
	return {
		systemImage: isUp ? 'arrow.up.right' : 'arrow.down.right',
		color: isUp ? systemColors.orange : systemColors.green,
		amount,
		spoken: `${isUp ? 'up' : 'down'} ${amount}`
	};
}

export function trendLine(overview: VulnerabilityRiskOverview, days: number): ChartPoint[] {
	const points = overview.trend.flatMap((point) => {
		const timestamp = dayTimestamp(point.date);
		return timestamp === undefined ? [] : [{ timestamp, value: point.riskScore }];
	});
	const newest = points.at(-1)?.timestamp ?? 0;
	return points.filter((point) => point.timestamp > newest - (days - 0.5) * dayMs);
}

export function trendStats(points: readonly ChartPoint[]) {
	const [first, ...rest] = points;
	if (!first || rest.length === 0) return undefined;
	const highest = rest.reduce((top, point) => (point.value >= top.value ? point : top), first);
	const lowest = rest.reduce((low, point) => (point.value <= low.value ? point : low), first);
	const total = points.reduce((sum, point) => sum + point.value, 0);
	return { highest, lowest, average: Math.round(total / points.length) };
}

export const statText = (point: ChartPoint) =>
	`${point.value} · ${formatShortDay(point.timestamp)}`;

export function severityColumns(summary: VulnerabilitySeveritySummary): BarSegment[] {
	return severitySegments(summary).segments.map((segment) => ({
		...segment,
		label: severityDisplayLabel(severityFromRaw(segment.id.toUpperCase())),
		text: formatCount(segment.value)
	}));
}

export const severityFromColumn = (id: string): VulnerabilitySeverity =>
	severityFromRaw(id.toUpperCase());

export function exposureSegments(exposure: VulnerabilityRiskExposure): BarSegment[] {
	const part = (
		id: keyof VulnerabilityRiskExposure,
		tint: SystemColorName,
		opacity: number
	): BarSegment => ({
		id,
		label: capitalized(id),
		value: exposure[id],
		text: formatCount(exposure[id]),
		tint,
		opacity
	});
	return [
		part('running', 'indigo', 1),
		part('stopped', 'indigo', 0.5),
		part('unused', 'gray', 0.6),
		...(exposure.unknown > 0 ? [part('unknown', 'gray', 0.3)] : [])
	];
}

export function shareOf(count: number, total: number): number {
	return total > 0 ? Math.min(Math.max(count / total, 0), 1) : 0;
}

type DriverID = 'knownExploited' | 'overdueKnownExploited' | 'highEpss' | 'exposedCriticalHigh';

const driverStyles: {
	id: DriverID;
	label: string;
	systemImage: string;
	tint: SystemColorName;
	needsThreatData: boolean;
}[] = [
	{
		id: 'knownExploited',
		label: 'Known exploited',
		systemImage: 'flame.fill',
		tint: 'red',
		needsThreatData: true
	},
	{
		id: 'overdueKnownExploited',
		label: 'Overdue known exploited',
		systemImage: 'clock.badge.exclamationmark',
		tint: 'pink',
		needsThreatData: true
	},
	{
		id: 'highEpss',
		label: 'High exploit probability',
		systemImage: 'bolt.fill',
		tint: 'orange',
		needsThreatData: true
	},
	{
		id: 'exposedCriticalHigh',
		label: 'Exposed critical and high',
		systemImage: 'play.circle.fill',
		tint: 'indigo',
		needsThreatData: false
	}
];

export function driverRows(overview: VulnerabilityRiskOverview) {
	const { threatDataAvailable } = overviewPresentation(overview);
	return driverStyles.map(({ needsThreatData, ...style }) => {
		const count = overview.drivers[style.id];
		const isAvailable = threatDataAvailable || !needsThreatData;
		return {
			...style,
			value: isAvailable ? formatCount(count) : undefined,
			change: isAvailable ? driverChange(count, overview.drivers7dAgo?.[style.id]) : undefined
		};
	});
}

export type DriverRow = ReturnType<typeof driverRows>[number];

export function weekComparison(overview: VulnerabilityRiskOverview) {
	const previous = overview.drivers7dAgo;
	if (!previous) return [];
	const { threatDataAvailable } = overviewPresentation(overview);
	const metrics: { id: keyof VulnerabilityRiskDrivers; label: string; tint: SystemColorName }[] = [
		{ id: 'findings', label: 'Findings', tint: 'blue' },
		...driverStyles.filter((style) => threatDataAvailable || !style.needsThreatData)
	];
	return metrics.flatMap(({ id, label, tint }) => {
		const now = overview.drivers[id];
		const before = previous[id];
		const largest = Math.max(now, before);
		if (largest <= 0) return [];
		return [
			{
				id,
				label,
				tint,
				accessibility: `${label}, ${formatCount(now)} today, ${formatCount(before)} 7 days ago`,
				now: { text: formatCount(now), fraction: now / largest },
				before: { text: formatCount(before), fraction: before / largest },
				change: driverChange(now, before)
			}
		];
	});
}

export type WeekComparison = ReturnType<typeof weekComparison>[number];

export function rankedFindings(overview: VulnerabilityRiskOverview, rank: FindingRank) {
	const findings = rank === 'risk' ? overview.riskiestFindings : overview.prevalentFindings;
	const mostImages = findings.reduce((most, finding) => Math.max(most, finding.imagesAffected), 0);
	return findings.map((finding) => {
		const severity = severityFromRaw(finding.severity.toUpperCase());
		const risk = Math.round(finding.risk * 10);
		const images = pluralCount(finding.imagesAffected, 'image');
		return {
			id: finding.vulnerabilityId,
			severity,
			tint: severityColor(severity),
			knownExploited: finding.knownExploited,
			package: `${finding.pkgName} → ${finding.fixedVersion || 'No fix'}`,
			value: rank === 'risk' ? String(risk) : formatCount(finding.imagesAffected),
			caption: rank === 'risk' ? images : `Risk ${risk}`,
			fraction: rank === 'risk' ? shareOf(risk, 100) : shareOf(finding.imagesAffected, mostImages)
		};
	});
}

export type RankedFinding = ReturnType<typeof rankedFindings>[number];

export function rankedImages(overview: VulnerabilityRiskOverview) {
	return overview.riskiestImages.map((image) => {
		const isScored = image.scoreStatus !== 'unavailable';
		return {
			id: image.imageId,
			name: image.imageName,
			tint: isScored ? riskBandColor(image.riskBand) : systemColors.gray,
			value: isScored ? String(image.riskScore) : undefined,
			fraction: isScored ? shareOf(image.riskScore, 100) : 0,
			caption: [
				capitalized(image.exposure),
				`${formatCount(image.findings)} ${image.findings === 1 ? 'finding' : 'findings'}`,
				...(image.knownExploited > 0
					? [`${formatCount(image.knownExploited)} known exploited`]
					: [])
			].join(' · ')
		};
	});
}

export type RankedImage = ReturnType<typeof rankedImages>[number];
