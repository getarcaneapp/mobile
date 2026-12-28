import { describe, expect, it } from 'vite-plus/test';

import { monotonePath } from '../chart-path';

describe('monotonePath', () => {
	it('handles empty and single point series', () => {
		expect(monotonePath([])).toBe('');
		expect(monotonePath([[1.26, 2]])).toBe('M1.3,2');
	});

	it('draws a straight line through two points', () => {
		expect(
			monotonePath([
				[0, 0],
				[3, 6]
			])
		).toBe('M0,0 C1,2 2,4 3,6');
	});

	it('flattens the curve at a peak so it never overshoots', () => {
		expect(
			monotonePath([
				[0, 0],
				[3, 6],
				[6, 0]
			])
		).toBe('M0,0 C1,2 2,6 3,6 C4,6 5,2 6,0');
	});
});
