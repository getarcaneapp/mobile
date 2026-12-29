import { describe, expect, it } from 'vite-plus/test';

import { keepEdits, sameEntries } from '../edited-values';

describe('keepEdits', () => {
	const original = { gravatar: false, limit: '2' };

	it('takes every reloaded value when nothing was edited', () => {
		const loaded = { gravatar: true, limit: '5' };
		expect(keepEdits(original, original, loaded)).toEqual(loaded);
	});

	it('keeps edited fields and refreshes the others', () => {
		const values = { gravatar: false, limit: '10' };
		expect(keepEdits(values, original, { gravatar: true, limit: '5' })).toEqual({
			gravatar: true,
			limit: '10'
		});
	});

	it('is clean again when the server now has the edited value', () => {
		const loaded = { gravatar: false, limit: '10' };
		expect(keepEdits({ gravatar: false, limit: '10' }, original, loaded)).toEqual(loaded);
	});
});

describe('sameEntries', () => {
	it('treats missing, empty and off as the same value', () => {
		expect(sameEntries({ name: '', enabled: false }, {})).toBe(true);
		expect(sameEntries({}, { name: undefined })).toBe(true);
	});

	it('finds added, changed and removed values', () => {
		expect(sameEntries({ name: 'a' }, {})).toBe(false);
		expect(sameEntries({ name: 'a' }, { name: 'b' })).toBe(false);
		expect(sameEntries({}, { enabled: true })).toBe(false);
	});
});
