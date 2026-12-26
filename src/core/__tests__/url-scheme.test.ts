import { describe, expect, it } from 'vite-plus/test';

import { urlAuthority, urlScheme } from '../networking/url-scheme';

describe('url scheme helpers', () => {
	it('reads the scheme in lower case', () => {
		expect(urlScheme('HTTPS://a.b')).toBe('https');
		expect(urlScheme('mailto:a@b')).toBe('mailto');
		expect(urlScheme('git+ssh://a')).toBe('git+ssh');
		for (const value of ['', ':', 'a.b/x', '1http://a', ' http://a', 'a b:c'])
			expect(urlScheme(value)).toBeUndefined();
	});

	it('reads everything up to the path, query or fragment', () => {
		expect(urlAuthority('https://u@a.b:443/x')).toBe('u@a.b:443');
		expect(urlAuthority('https://[::1]:80?q')).toBe('[::1]:80');
		expect(urlAuthority('https://a.b#x/y')).toBe('a.b');
		expect(urlAuthority('https://')).toBe('');
		expect(urlAuthority('mailto:a@b')).toBeUndefined();
	});
});
