import { expect, it } from 'vite-plus/test';

import { visibleSelection } from '../row-selection';

it('drops selected rows that are no longer in the list and keeps the order', () => {
	const rows = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
	expect(visibleSelection(['c', 'gone', 'a'], rows)).toEqual(['c', 'a']);
	expect(visibleSelection(['a'], [])).toEqual([]);
	expect(visibleSelection([], rows)).toEqual([]);
});
