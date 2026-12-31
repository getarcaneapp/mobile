import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	canMoveBetweenAgents,
	droppedTarget,
	dropPanel,
	dropPanelEdge,
	dropPanelLayout,
	dropPanelTitle,
	dropTileAt,
	nextPageID,
	pageTurn,
	previousPageID,
	turnedPage
} from '../drag-to-move-model';

const agents = (count: number) => Array.from({ length: count }, (_, index) => String(index + 1));
const allowed = () => true;

describe('canMoveBetweenAgents', () => {
	const environment = (id: string, enabled = true, status = 'online') => ({ id, enabled, status });

	it('needs two enabled agents', () => {
		assert.equal(canMoveBetweenAgents([environment('0')], allowed), false);
		assert.equal(canMoveBetweenAgents([environment('0'), environment('1', false)], allowed), false);
		assert.equal(canMoveBetweenAgents([environment('0'), environment('1')], allowed), true);
	});

	it('stays available while an agent is briefly offline', () => {
		assert.equal(
			canMoveBetweenAgents([environment('0'), environment('1', true, 'offline')], allowed),
			true
		);
	});

	it('needs an agent the user can deploy to', () => {
		const environments = [environment('0'), environment('1')];
		assert.equal(
			canMoveBetweenAgents(environments, (perm) => perm !== 'projects:create'),
			false
		);
		assert.equal(
			canMoveBetweenAgents(environments, (_perm, envID) => envID === '1'),
			true
		);
	});
});

describe('dropPanelEdge', () => {
	it('opens the panel away from the finger', () => {
		assert.equal(dropPanelEdge(100, 1000), 'bottom');
		assert.equal(dropPanelEdge(900, 1000), 'top');
	});
});

describe('dropPanelTitle', () => {
	it('names the hovered agent', () => {
		const targets = [{ id: '1', name: 'Homelab' }];
		assert.equal(dropPanelTitle(targets, undefined), 'Move to');
		assert.equal(dropPanelTitle(targets, '1'), 'Move to Homelab');
	});
});

describe('dropPanelLayout', () => {
	const size = { width: 800, height: 1000 };

	it('spreads a few agents across one row', () => {
		const layout = dropPanelLayout({ ...size, ids: agents(2), edge: 'bottom' });
		assert.deepEqual(layout.rows, [['1', '2']]);
		const [first, second] = layout.tiles;
		assert.ok(first && second);
		assert.equal(first.width, second.width);
		assert.equal(second.x + second.width, layout.panel.x + layout.panel.width - dropPanel.padding);
	});

	it('fits two agents per row on phones', () => {
		for (const width of [320, 360, 393, 440]) {
			const layout = dropPanelLayout({ width, height: 700, ids: agents(5), edge: 'bottom' });
			assert.deepEqual(layout.rows, [['1', '2'], ['3', '4'], ['5']]);
		}
	});

	it('anchors to the chosen edge inside the insets', () => {
		const insets = { top: 20, bottom: 30 };
		const top = dropPanelLayout({ ...size, ids: agents(3), edge: 'top', insets });
		const bottom = dropPanelLayout({ ...size, ids: agents(3), edge: 'bottom', insets });
		assert.equal(top.panel.y, 20 + dropPanel.margin);
		assert.equal(bottom.panel.y + bottom.panel.height, 1000 - 30 - dropPanel.margin);
	});

	it('keeps every tile inside the panel and the panel inside the screen', () => {
		for (const [width, height] of [
			[320, 480],
			[393, 660],
			[852, 260],
			[420, 800],
			[600, 500],
			[720, 300],
			[800, 1000],
			[1200, 700]
		] as const) {
			for (const count of [1, 2, 7, 23, 40, 120]) {
				for (const edge of ['top', 'bottom'] as const) {
					const { pageCount } = dropPanelLayout({ width, height, ids: agents(count), edge });
					const seen: string[] = [];
					for (let page = 0; page < pageCount; page += 1) {
						const layout = dropPanelLayout({ width, height, ids: agents(count), edge, page });
						const { panel, tiles } = layout;
						seen.push(...layout.rows.flat());
						assert.ok(panel.y >= 0 && panel.y + panel.height <= height);
						for (const tile of tiles) {
							assert.ok(tile.x >= panel.x && tile.x + tile.width <= panel.x + panel.width + 0.001);
							assert.ok(tile.y >= panel.y && tile.y + tile.height <= panel.y + panel.height);
							const middle = dropTileAt(tiles, tile.x + tile.width / 2, tile.y + tile.height / 2);
							assert.equal(middle, tile.id);
						}
					}
					assert.deepEqual(seen, agents(count));
				}
			}
		}
	});

	it('shrinks tiles when many agents would cover the list', () => {
		const few = dropPanelLayout({ ...size, ids: agents(4), edge: 'top' });
		const many = dropPanelLayout({ ...size, ids: agents(40), edge: 'top' });
		assert.ok(many.tileHeight < few.tileHeight);
	});

	it('shows Previous and Next only where there is a page to turn to', () => {
		const at = (page: number) =>
			dropPanelLayout({ width: 600, height: 800, ids: agents(120), edge: 'top', page });
		const pagers = (page: number) =>
			at(page)
				.tiles.map((tile) => tile.id)
				.filter((id) => id === previousPageID || id === nextPageID);
		const last = at(0).pageCount - 1;
		assert.ok(last > 1);
		assert.deepEqual(pagers(0), [nextPageID]);
		assert.deepEqual(pagers(1), [previousPageID, nextPageID]);
		assert.deepEqual(pagers(last), [previousPageID]);
		assert.deepEqual(at(last).panel, at(0).panel);
		assert.equal(at(99).page, last);
		assert.equal(dropPanelLayout({ ...size, ids: agents(5), edge: 'top' }).pageCount, 1);
	});
});

describe('page turning', () => {
	it('follows the hovered pager and stops at the ends', () => {
		assert.equal(pageTurn(nextPageID), 1);
		assert.equal(pageTurn(previousPageID), -1);
		assert.equal(pageTurn('1'), 0);
		assert.equal(pageTurn(undefined), 0);
		assert.equal(turnedPage(0, -1, 3), 0);
		assert.equal(turnedPage(1, 1, 3), 2);
		assert.equal(turnedPage(2, 1, 3), 2);
	});

	it('turns from the page on screen after a resize leaves fewer pages', () => {
		const ids = agents(64);
		const wide = dropPanelLayout({ width: 844, height: 350, ids, edge: 'top', page: 99 });
		const tall = { width: 390, height: 750, ids, edge: 'top' } as const;
		const shown = dropPanelLayout({ ...tall, page: wide.page });
		assert.ok(wide.page > shown.pageCount - 1);
		const previous = turnedPage(wide.page, -1, shown.pageCount);
		assert.equal(dropPanelLayout({ ...tall, page: previous }).page, shown.page - 1);
	});

	it('never treats a pager as an agent', () => {
		assert.equal(droppedTarget([{ id: '1' }], nextPageID), undefined);
	});
});

describe('dropTileAt', () => {
	const { tiles, panel } = dropPanelLayout({
		width: 800,
		height: 1000,
		ids: agents(3),
		edge: 'bottom'
	});

	it('returns nothing outside every tile', () => {
		assert.equal(dropTileAt(tiles, panel.x + 1, panel.y + 1), undefined);
		assert.equal(dropTileAt(tiles, 400, 10), undefined);
		assert.equal(dropTileAt([], 400, 900), undefined);
	});
});

describe('droppedTarget', () => {
	it('only accepts an agent that is still a target', () => {
		const targets = [{ id: '1' }, { id: '2' }];
		assert.deepEqual(droppedTarget(targets, '2'), { id: '2' });
		assert.equal(droppedTarget(targets, '3'), undefined);
		assert.equal(droppedTarget(targets, undefined), undefined);
	});
});
