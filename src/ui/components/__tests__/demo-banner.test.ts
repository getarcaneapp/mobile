import { expect, it } from 'vite-plus/test';

import { formatRemaining } from '../demo-banner.types';

it.each([
	[0, '0:00 remaining'],
	[59.6, '1:00 remaining'],
	[61, '1:01 remaining'],
	[1800, '30:00 remaining']
])('formats %d seconds', (seconds, expected) => {
	expect(formatRemaining(seconds)).toBe(expected);
});
