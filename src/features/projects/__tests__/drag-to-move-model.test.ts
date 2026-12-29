import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	canMoveBetweenAgents,
	droppedTarget,
	dropPanel,
	dropPanelEdge,
	dropPanelLayout,
	dropPanelTitle,
	dropTileAt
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

	it('anchors to the chosen edge inside the insets', () => {
		const insets = { top: 20, bottom: 30 };
		const top = dropPanelLayout({ ...size, ids: agents(3), edge: 'top', insets });
		const bottom = dropPanelLayout({ ...size, ids: agents(3), edge: 'bottom', insets });
		assert.equal(top.panel.y, 20 + dropPanel.margin);
		assert.equal(bottom.panel.y + bottom.panel.height, 1000 - 30 - dropPanel.margin);
	});

	it('wraps and keeps every tile inside the panel without overlaps', () => {
		for (const width of [420, 600, 800, 1200]) {
			const layout = dropPanelLayout({ width, height: 800, ids: agents(23), edge: 'top' });
			const { panel, tiles } = layout;
			assert.deepEqual(layout.rows.flat(), agents(23));
			for (const tile of tiles) {
				assert.ok(tile.x >= panel.x && tile.x + tile.width <= panel.x + panel.width + 0.001);
				assert.ok(tile.y >= panel.y && tile.y + tile.height <= panel.y + panel.height);
				const middle = dropTileAt(tiles, tile.x + tile.width / 2, tile.y + tile.height / 2);
				assert.equal(middle, tile.id);
			}
		}
	});

	it('shrinks tiles when many agents would cover the list', () => {
		const few = dropPanelLayout({ ...size, ids: agents(4), edge: 'top' });
		const many = dropPanelLayout({ ...size, ids: agents(40), edge: 'top' });
		assert.ok(many.tileHeight < few.tileHeight);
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
