import { describe, expect, it } from 'vite-plus/test';

import { adjustNumber, boundedNumber, stepperRange } from '../form-fields.types';

describe('stepperRange', () => {
	it.each([
		[1, 10],
		[0, 24],
		[1, 50]
	])('keeps the stepper for %i–%i', (min, max) => {
		expect(stepperRange(min, max)).toEqual({ min, max });
	});

	it.each([
		[8, 128],
		[0, 100],
		[60, 14400],
		[15, 525600],
		[0, 100000]
	])('drops the stepper for %i–%i', (min, max) => {
		expect(stepperRange(min, max)).toBeUndefined();
	});

	it('drops the stepper when a limit is missing', () => {
		expect(stepperRange()).toBeUndefined();
		expect(stepperRange(1)).toBeUndefined();
		expect(stepperRange(undefined, 10)).toBeUndefined();
	});
});

describe('number field values', () => {
	it('steps within the limits', () => {
		expect(adjustNumber('5', 1, 1, 10)).toBe('6');
		expect(adjustNumber('10', 1, 1, 10)).toBe('10');
		expect(adjustNumber('1', -1, 1, 10)).toBe('1');
		expect(adjustNumber('', 1, 1, 10)).toBe('2');
		expect(adjustNumber('500', -1, 1, 10)).toBe('10');
	});

	it('bounds typed text', () => {
		expect(boundedNumber('30', 0, 3650)).toBe(30);
		expect(boundedNumber('99999', 0, 3650)).toBe(3650);
		expect(boundedNumber('', 0, 3650)).toBe(0);
	});
});
