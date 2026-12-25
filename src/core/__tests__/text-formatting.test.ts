import { describe, expect, it } from 'vite-plus/test';

import {
	deletingLastPathComponent,
	fileExtension,
	lastPathComponent,
	routeGroupName
} from '../paths';
import { prettySortedJSON } from '../sorted-json';
import { capitalizedParts, capitalizedWords } from '../title-case';

describe('capitalizing', () => {
	it('starts words after spaces', () => {
		expect(capitalizedWords('NOT found')).toBe('Not Found');
		expect(capitalizedWords('auto-heal')).toBe('Auto-heal');
		expect(capitalizedWords('')).toBe('');
	});

	it('starts words after anything but letters, numbers and apostrophes', () => {
		expect(capitalizedParts("auto-heal (won't 4x)")).toBe("Auto-Heal (Won't 4x)");
	});
});

describe('paths', () => {
	it('splits off the last component', () => {
		expect(lastPathComponent('/a/b.txt//')).toBe('b.txt');
		expect(lastPathComponent('//')).toBe('/');
		expect(lastPathComponent('')).toBe('');
		expect(deletingLastPathComponent('/a/b/')).toBe('/a');
		expect(deletingLastPathComponent('/a')).toBe('/');
		expect(deletingLastPathComponent('a')).toBe('');
	});

	it('reads file extensions', () => {
		expect(fileExtension('a.tar.GZ')).toBe('.GZ');
		for (const name of ['', 'a', 'a.', 'a.b c']) expect(fileExtension(name)).toBe('');
	});

	it('reads route group names', () => {
		expect(routeGroupName('(images)')).toBe('images');
		for (const segment of [undefined, '', '()', 'images', '(images'])
			expect(routeGroupName(segment)).toBeUndefined();
	});
});

describe('prettySortedJSON', () => {
	it('sorts keys and spaces the separator without touching strings', () => {
		expect(prettySortedJSON({ b: [], a: { 'x": y': ['q": r', null], c: undefined }, d: {} })).toBe(
			[
				'{',
				'  "a" : {',
				'    "x\\": y" : [',
				'      "q\\": r",',
				'      null',
				'    ]',
				'  },',
				'  "b" : [],',
				'  "d" : {}',
				'}'
			].join('\n')
		);
	});
});
