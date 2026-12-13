import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import { UpdaterOverview } from '@/sdk/models/updater/Updater';

import {
	overviewBars,
	overviewHasActivity,
	overviewPeak,
	overviewStats,
	updatedResourceSubtitle
} from '../updater-overview-logic';

vi.mock('@/theme/colors', () => ({
	systemColors: new Proxy({}, { get: (_target, key) => String(key) })
}));

const now = Date.parse('2026-12-10T15:00:00Z');

describe('updater overview', () => {
	it('decodes the overview and tolerates missing fields', () => {
		const overview = UpdaterOverview.decode({
			totals: { updated: 4, failed: 1, blocked: 2, containers: 3, projects: 1 },
			trend: [{ date: '2026-12-09', updated: 3, failed: 1 }],
			topContainers: [
				{ name: 'web', project: 'shop', updates: 3, lastUpdatedAt: '2026-12-09T10:00:00Z' }
			],
			recent: [{ name: 'web', updatedAt: '2026-12-09T10:00:00Z', image: 'nginx:1.27' }]
		});
		assert.equal(overview.totals.updated, 4);
		assert.deepEqual(overview.topProjects, []);
		assert.equal(overview.projectsUnavailable, false);
		assert.equal(overview.topContainers[0]?.project, 'shop');
		assert.equal(overview.recent[0]?.image, 'nginx:1.27');
		assert.equal(UpdaterOverview.decode({}).totals.containers, 0);
	});

	it('fills every day in the range with the trend points', () => {
		const bars = overviewBars(
			{
				trend: [
					{ date: '2026-12-10', updated: 2, failed: 0 },
					{ date: '2026-12-08', updated: 1, failed: 3 }
				]
			},
			30,
			now
		);
		assert.equal(bars.length, 30);
		assert.equal(bars[0]?.date, '2026-11-11');
		assert.deepEqual(bars[29], { date: '2026-12-10', updated: 2, failed: 0 });
		assert.deepEqual(bars[27], { date: '2026-12-08', updated: 1, failed: 3 });
		assert.equal(overviewPeak(bars), 4);
		assert.equal(overviewPeak(overviewBars({ trend: [] }, 7, now)), 1);
	});

	it('hides project totals when projects are unavailable', () => {
		const overview = UpdaterOverview.decode({
			totals: { updated: 0, failed: 0, blocked: 1, containers: 0, projects: 0 },
			projectsUnavailable: true
		});
		assert.equal(overviewHasActivity(overview), true);
		assert.deepEqual(
			overviewStats(overview).map((stat) => stat.id),
			['updated', 'containers', 'failed', 'blocked']
		);
		assert.equal(overviewHasActivity(UpdaterOverview.decode({})), false);
	});

	it('describes an updated resource', () => {
		assert.equal(
			updatedResourceSubtitle(
				{ name: 'web', project: 'shop', updates: 2, lastUpdatedAt: '2026-12-10T13:00:00Z' },
				now
			),
			'shop · Last updated 2 hours ago'
		);
		assert.equal(updatedResourceSubtitle({ name: 'db', updates: 1, lastUpdatedAt: '' }, now), '');
	});
});
