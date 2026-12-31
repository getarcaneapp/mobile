import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'vite-plus/test';

import { useDragToMoveStore, type ProjectDrag } from '../drag-to-move-store';

const drag = {
	listKey: 'list',
	item: { id: '1/web', environmentID: '1', value: { id: 'web' } },
	edge: 'top'
} as ProjectDrag;
const state = () => useDragToMoveStore.getState();

describe('useDragToMoveStore', () => {
	beforeEach(() => useDragToMoveStore.setState({ drag: undefined, hoveredID: undefined }));

	it('ignores hovering without a drag', () => {
		state().hover('2');
		assert.equal(state().hoveredID, undefined);
	});

	it('clears the drag and the hovered agent together', () => {
		state().begin(drag);
		state().hover('2');
		assert.equal(state().hoveredID, '2');
		state().end('list');
		assert.equal(state().drag, undefined);
		assert.equal(state().hoveredID, undefined);
	});

	it('keeps the drag when another list or row goes away', () => {
		state().begin(drag);
		state().end('other');
		state().end('list', '1/api');
		assert.equal(state().drag, drag);
		state().end('list', '1/web');
		assert.equal(state().drag, undefined);
	});
});
