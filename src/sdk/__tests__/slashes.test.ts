import { describe, expect, it } from 'vite-plus/test';

import { trimLeadingSlashes, trimSlashes, trimTrailingSlashes } from '../client/slashes';

describe('slash trimming', () => {
	it.each([
		['', '', '', ''],
		['///', '', '', ''],
		['a/b', 'a/b', 'a/b', 'a/b'],
		['//a//b//', 'a//b//', '//a//b', 'a//b'],
		[' /a/ ', ' /a/ ', ' /a/ ', ' /a/ ']
	])('trims %j', (path, leading, trailing, both) => {
		expect(trimLeadingSlashes(path)).toBe(leading);
		expect(trimTrailingSlashes(path)).toBe(trailing);
		expect(trimSlashes(path)).toBe(both);
	});
});
