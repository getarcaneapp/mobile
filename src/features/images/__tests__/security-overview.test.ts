import { describe, expect, it, vi } from 'vite-plus/test';

import type {
	VulnerabilityRiskDrivers,
	VulnerabilityRiskFinding,
	VulnerabilityRiskImage,
	VulnerabilityRiskOverview
} from '@/sdk/types/VulnerabilityRiskOverview';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, key) => String(key) })
}));

import {
	driverRows,
	exposureSegments,
	overviewPresentation,
	rankedFindings,
	rankedImages,
	riskBandForScore,
	riskZones,
	severityColumns,
	severityFromColumn,
	shareOf,
	trendLine,
	trendStats,
	weekComparison
} from '../security/security-overview-logic';

const drivers = (values: Partial<VulnerabilityRiskDrivers> = {}): VulnerabilityRiskDrivers => ({
	knownExploited: 0,
	overdueKnownExploited: 0,
	highEpss: 0,
	exposedCriticalHigh: 0,
	fixable: 0,
	findings: 0,
	imagesScanned: 1,
	imagesTotal: 1,
	scoredImages: 1,
	...values
});

const finding = (values: Partial<VulnerabilityRiskFinding>): VulnerabilityRiskFinding => ({
	vulnerabilityId: 'CVE-1',
	pkgName: 'openssl',
	severity: 'HIGH',
	cvss: 7,
	risk: 5.3,
	knownExploited: false,
	ransomware: false,
	imagesAffected: 1,
	runningImagesAffected: 1,
	...values
});

const image = (values: Partial<VulnerabilityRiskImage>): VulnerabilityRiskImage => ({
	imageId: 'sha256:1',
	imageName: 'nginx:latest',
	exposure: 'running',
	runningContainers: 1,
	critical: 0,
	high: 0,
	findings: 1,
	fixable: 0,
	knownExploited: 0,
	riskBand: 'medium',
	riskScore: 53,
	scoreStatus: 'complete',
	...values
});

const overview = (values: Partial<VulnerabilityRiskOverview> = {}): VulnerabilityRiskOverview => ({
	riskScore: 53,
	riskBand: 'medium',
	scoreStatus: 'complete',
	computedAt: '2026-12-28T00:00:00Z',
	trend: [],
	drivers: drivers(),
	summary: { critical: 6, high: 477, medium: 448, low: 165, unknown: 5, total: 1101 },
	exposure: { running: 0, stopped: 0, unused: 0, unknown: 0 },
	riskiestImages: [],
	riskiestFindings: [],
	prevalentFindings: [],
	threatIntel: { enabled: true, stale: false, lastSyncedAt: '2026-12-28T00:00:00Z' },
	...values
});

describe('risk bands', () => {
	it('matches the server thresholds', () => {
		expect([0, 1, 39, 40, 69, 70, 89, 90, 100].map(riskBandForScore)).toEqual([
			'none',
			'low',
			'low',
			'medium',
			'medium',
			'high',
			'high',
			'critical',
			'critical'
		]);
	});

	it('covers the whole scale without gaps', () => {
		const zones = riskZones().toReversed();
		expect(zones[0]?.low).toBe(0);
		expect(zones.at(-1)?.high).toBe(100);
		zones.slice(1).forEach((zone, index) => expect(zone.low).toBe(zones[index]?.high));
	});
});

describe('patch priority', () => {
	it('describes the score and its change', () => {
		expect(overviewPresentation(overview({ delta7d: 4 })).accessibility).toBe(
			'Patch priority 53 out of 100, Medium, up 4 in 7 days'
		);
	});

	it('hides an unavailable score', () => {
		const presentation = overviewPresentation(overview({ scoreStatus: 'unavailable' }));
		expect(presentation.scoreTarget).toBe(0);
		expect(presentation.bandLabel).toBe('Unavailable');
	});
});

describe('trend', () => {
	const trend = [
		{ date: '2026-09-01', riskScore: 90 },
		{ date: '2026-11-28', riskScore: 80 },
		{ date: '2026-11-29', riskScore: 40 },
		{ date: '2026-12-20', riskScore: 62 },
		{ date: '2026-12-28', riskScore: 53 }
	];

	it('cuts the range by date, not by number of snapshots', () => {
		expect(trendLine(overview({ trend }), 30).map((point) => point.value)).toEqual([40, 62, 53]);
		expect(trendLine(overview({ trend }), 90).map((point) => point.value)).toEqual([
			80, 40, 62, 53
		]);
	});

	it('spaces points by day and skips invalid dates', () => {
		const points = trendLine(
			overview({ trend: [{ date: 'soon', riskScore: 1 }, ...trend.slice(3)] }),
			30
		);
		expect(points).toHaveLength(2);
		expect(((points[1]?.timestamp ?? 0) - (points[0]?.timestamp ?? 0)) / 86_400_000).toBe(8);
	});

	it('finds the extremes and average', () => {
		const stats = trendStats(trendLine(overview({ trend }), 30));
		expect([stats?.highest.value, stats?.lowest.value, stats?.average]).toEqual([62, 40, 52]);
		expect(trendStats([])).toBeUndefined();
		expect(trendStats([{ timestamp: 0, value: 1 }])).toBeUndefined();
	});
});

describe('charts', () => {
	it('names every severity column in full and maps it back to a filter', () => {
		const columns = severityColumns(overview().summary);
		expect(columns.map((column) => column.label)).toEqual([
			'Critical',
			'High',
			'Medium',
			'Low',
			'Unknown'
		]);
		expect(columns.map((column) => severityFromColumn(column.id))).toEqual([
			'CRITICAL',
			'HIGH',
			'MEDIUM',
			'LOW',
			'UNKNOWN'
		]);
	});

	it('lists unknown exposure only when present', () => {
		const exposure = { running: 3, stopped: 2, unused: 1, unknown: 0 };
		expect(exposureSegments(exposure)).toHaveLength(3);
		expect(exposureSegments({ ...exposure, unknown: 4 })).toHaveLength(4);
	});

	it('keeps shares between zero and one', () => {
		expect([shareOf(1, 4), shareOf(1, 0), shareOf(5, 4)]).toEqual([0.25, 0, 1]);
	});
});

describe('risk drivers', () => {
	it('compares each driver with last week', () => {
		const rows = driverRows(
			overview({
				drivers: drivers({ knownExploited: 5, highEpss: 2 }),
				drivers7dAgo: drivers({ knownExploited: 3, highEpss: 2 })
			})
		);
		const exploited = rows.find((row) => row.id === 'knownExploited');
		expect(exploited?.value).toBe('5');
		expect(exploited?.change?.spoken).toBe('up 2');
		expect(rows.find((row) => row.id === 'highEpss')?.change).toBeUndefined();
	});

	it('hides counts that need threat intelligence when it is off', () => {
		const disabled = overview({
			threatIntel: { enabled: false, stale: false },
			drivers: drivers({ knownExploited: 5, exposedCriticalHigh: 7 }),
			drivers7dAgo: drivers({ knownExploited: 3, exposedCriticalHigh: 9 })
		});
		const available = driverRows(disabled).filter((row) => row.value !== undefined);
		expect(available.map((row) => row.id)).toEqual(['exposedCriticalHigh']);
		expect(weekComparison(disabled).map((metric) => metric.id)).toEqual(['exposedCriticalHigh']);
	});

	it('scales both bars to the larger week and drops empty metrics', () => {
		const comparison = weekComparison(
			overview({
				drivers: drivers({ findings: 50 }),
				drivers7dAgo: drivers({ findings: 200 })
			})
		);
		expect(comparison).toHaveLength(1);
		expect(comparison[0]?.now.fraction).toBe(0.25);
		expect(comparison[0]?.before.fraction).toBe(1);
		expect(weekComparison(overview())).toEqual([]);
	});
});

describe('rankings', () => {
	it('ranks findings by risk or by affected images', () => {
		const ranked = overview({
			riskiestFindings: [finding({ risk: 5.3, fixedVersion: '3.0.2' })],
			prevalentFindings: [
				finding({ vulnerabilityId: 'CVE-2', imagesAffected: 8 }),
				finding({ vulnerabilityId: 'CVE-3', imagesAffected: 2 })
			]
		});
		const [risk] = rankedFindings(ranked, 'risk');
		expect([risk?.value, risk?.caption, risk?.fraction]).toEqual(['53', '1 image', 0.53]);
		expect(risk?.package).toBe('openssl → 3.0.2');
		expect(rankedFindings(ranked, 'prevalence').map((row) => row.fraction)).toEqual([1, 0.25]);
	});

	it('leaves unscored images without a value or bar', () => {
		const [scored, unscored] = rankedImages(
			overview({
				riskiestImages: [
					image({ findings: 120, knownExploited: 2 }),
					image({ scoreStatus: 'unavailable', exposure: 'unused' })
				]
			})
		);
		expect(scored?.caption).toBe('Running · 120 findings · 2 known exploited');
		expect(scored?.fraction).toBe(0.53);
		expect([unscored?.value, unscored?.fraction, unscored?.tint, unscored?.caption]).toEqual([
			undefined,
			0,
			'gray',
			'Unused · 1 finding'
		]);
	});
});
