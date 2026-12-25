import { describe, expect, it } from 'vite-plus/test';

import { isAuthCallbackLink, parseAppLink } from '../app-link';

describe('parseAppLink', () => {
	it('accepts the app scheme and path forms', () => {
		for (const prefix of ['arcane-mobile://', 'arcane-mobile:///', 'ARCANE-MOBILE://', '/'])
			expect(parseAppLink(`${prefix}Open/?tab=images#x`)?.action).toBe('open');
	});

	it('rejects other schemes and keeps extra path segments in the action', () => {
		for (const link of ['', 'open', 'https://open', 'arcane-mobile:/open'])
			expect(parseAppLink(link)).toBeUndefined();
		expect(parseAppLink('arcane-mobile:////open')?.action).toBe('/open');
		expect(parseAppLink('/open/x')?.action).toBe('open/x');
	});

	it('decodes the query, keeps the first value and skips malformed pairs', () => {
		const query = parseAppLink('/item?id=a%20b&id=c&name=My+App&bad=%E0&flag&&x=1=2#?id=z')?.query;
		expect([...(query ?? [])]).toEqual([
			['id', 'a b'],
			['name', 'My App'],
			['flag', ''],
			['x', '1=2']
		]);
	});
});

describe('isAuthCallbackLink', () => {
	it('matches only the sign-in callbacks', () => {
		for (const link of [
			'arcane-mobile://oidc-callback',
			'arcane-mobile:///passkey-callback?code=1',
			'ARCANE-MOBILE://OIDC-callback#x',
			'arcane-mobile://oidc-callback/x'
		])
			expect(isAuthCallbackLink(link)).toBe(true);
		for (const link of [
			'/oidc-callback',
			'arcane-mobile://oidc-callbacks',
			'https://oidc-callback'
		])
			expect(isAuthCallbackLink(link)).toBe(false);
	});
});
