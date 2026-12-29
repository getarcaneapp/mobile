import { describe, expect, it } from 'vite-plus/test';

import { formatPercent } from '../number-formatting';

describe('formatPercent', () => {
	it('never rounds a partial share to none or all', () => {
		expect([0, 0.0002, 0.823, 0.998, 1].map(formatPercent)).toEqual([
			'0%',
			'<1%',
			'82%',
			'>99%',
			'100%'
		]);
	});
});
