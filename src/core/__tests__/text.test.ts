import { describe, expect, it } from 'vite-plus/test';

import {
	consistsOf,
	isDigits,
	isHexDigit,
	isLetterOrNumber,
	isResourceName,
	isWhitespace,
	nonEmptyLines,
	parseWholeNumber,
	replaceRuns,
	splitWhere,
	trimCharacters,
	trimEndCharacters,
	trimSlashes,
	withoutPrefix
} from '../text';

describe('character checks', () => {
	it('accepts ASCII digits only', () => {
		expect(isDigits('0123')).toBe(true);
		for (const value of ['', '1.5', '-1', '1 ', '٣']) expect(isDigits(value)).toBe(false);
	});

	it('parses signed whole numbers', () => {
		expect(parseWholeNumber('+42')).toBe(42);
		expect(parseWholeNumber('-1')).toBe(-1);
		for (const value of ['', '+', '--1', '1e3', '0x10', '1.0', ' 1'])
			expect(parseWholeNumber(value)).toBeUndefined();
	});

	it('knows letters and numbers in every script', () => {
		expect(consistsOf('aZ9é中', isLetterOrNumber)).toBe(true);
		for (const character of ['_', '-', '—', '😀']) expect(isLetterOrNumber(character)).toBe(false);
	});

	it('rejects an empty value and any character that fails', () => {
		expect(consistsOf('', isHexDigit)).toBe(false);
		expect(consistsOf('ffG', isHexDigit)).toBe(false);
	});

	it('validates resource names', () => {
		for (const value of ['a', 'web-1', '9.x_y']) expect(isResourceName(value)).toBe(true);
		for (const value of ['', '-web', 'a b', 'é', 'web\n'])
			expect(isResourceName(value)).toBe(false);
	});
});

describe('trimming and splitting', () => {
	it('trims only the given characters', () => {
		expect(trimSlashes('//a/b//')).toBe('a/b');
		expect(trimSlashes('///')).toBe('');
		expect(trimEndCharacters('/a//', '/')).toBe('/a');
		expect(trimCharacters('/ web /', '/ ')).toBe('web');
	});

	it('removes a prefix once', () => {
		expect(withoutPrefix('sha256:sha256:ab', 'sha256:')).toBe('sha256:ab');
		expect(withoutPrefix('ab', 'sha256:')).toBe('ab');
	});

	it('splits without empty parts', () => {
		expect(splitWhere('  a \t b ', isWhitespace)).toEqual(['a', 'b']);
		expect(nonEmptyLines('a\r\n\nb\rc\n')).toEqual(['a', 'b', 'c']);
		expect(nonEmptyLines('')).toEqual([]);
	});

	it('replaces each run once', () => {
		expect(replaceRuns(' my  app ', isWhitespace, () => '-')).toBe('-my-app-');
	});
});
