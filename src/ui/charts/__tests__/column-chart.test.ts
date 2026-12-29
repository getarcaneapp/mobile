import { describe, expect, it } from 'vite-plus/test';

import { nearestIndex } from '../chart-math';
import { columnHeights } from '../column-chart.types';

describe('columnHeights', () => {
	it('scales to the largest value', () => {
		expect(columnHeights([50, 100], 120)).toEqual([60, 120]);
	});

	it('keeps small values visible and taller than empty ones', () => {
		const [small = 0, , empty = 0] = columnHeights([1, 1000, 0], 120);
		expect(small).toBeGreaterThan(empty);
		expect(empty).toBeGreaterThan(0);
	});

	it('handles all zeros', () => {
		expect(columnHeights([0, 0], 120)).toEqual([3, 3]);
	});
});

describe('nearestIndex', () => {
	it('snaps to the closest position', () => {
		expect([-20, 4, 6, 26, 500].map((x) => nearestIndex([0, 10, 30], x))).toEqual([0, 0, 1, 2, 2]);
	});
});
