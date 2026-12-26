import { describe, expect, it } from 'vite-plus/test';

import { containsOnly, isDigits } from '../client/characters';

describe('character checks', () => {
	it('checks every character against the allowed ones', () => {
		expect(containsOnly('abba', 'ab')).toBe(true);
		expect(containsOnly('abc', 'ab')).toBe(false);
		expect(containsOnly('', 'ab')).toBe(true);
	});

	it('accepts only ASCII digits', () => {
		expect(isDigits('0123456789')).toBe(true);
		expect(isDigits('0'.repeat(400))).toBe(true);
		expect(isDigits(`${'9'.repeat(400)}x`)).toBe(false);
		for (const value of ['', 'e5', '0x1', '1_0', '.', '1.5', '-1', ' 1', '1\n', '٣', '1e3']) {
			expect(isDigits(value)).toBe(false);
		}
	});
});
