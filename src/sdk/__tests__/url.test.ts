import { describe, expect, it } from 'vite-plus/test';

import {
	appendingAPIPath,
	encodePathSegment,
	lastPathComponent,
	parseURL,
	splitURL,
	withQueryItems
} from '../client/url';
import { urlComponents } from '../oidc/urlComponents';

describe('parseURL', () => {
	it('splits every part', () => {
		expect(parseURL(' HTTPS://me:p:w@Arcane.test:8443/base/?a=1?b#top#2 ')).toEqual({
			scheme: 'https',
			user: 'me',
			password: 'p:w',
			host: 'Arcane.test',
			port: 8443,
			path: '/base/',
			query: 'a=1?b',
			fragment: 'top#2'
		});
	});

	it('keeps the host as typed', () => {
		expect(parseURL('https://Bücher.example')?.host).toBe('Bücher.example');
		expect(parseURL('https://xn--bcher-kva.example')?.host).toBe('xn--bcher-kva.example');
		expect(parseURL('http://[FE80::1%25en0]:3552/x')).toMatchObject({
			host: '[FE80::1%25en0]',
			port: 3552,
			path: '/x'
		});
	});

	it('leaves missing parts undefined', () => {
		expect(parseURL('http://host')).toEqual({ scheme: 'http', host: 'host', path: '/' });
		expect(parseURL('http://host:')).toEqual({ scheme: 'http', host: 'host', path: '/' });
		expect(parseURL('http://host?#')).toMatchObject({ query: '', fragment: '' });
	});

	it('looks for user info only before the path', () => {
		expect(parseURL('http://host/a@b')).toMatchObject({ user: undefined, host: 'host' });
		expect(parseURL('http://host?a@b')).toMatchObject({ user: undefined, host: 'host' });
		expect(parseURL('http://@host')).toMatchObject({ user: '', host: 'host' });
	});

	it('rejects text without a scheme and an authority', () => {
		for (const url of [
			'',
			'host',
			'//host',
			'://host',
			'1http://host',
			'h_t://host',
			'a:b',
			'http:/x'
		]) {
			expect(parseURL(url)).toBeUndefined();
		}
	});
});

describe('callback URLs', () => {
	it('accepts a scheme without an authority', () => {
		expect(splitURL('arcane-mobile:callback?code=1')).toEqual({
			scheme: 'arcane-mobile',
			path: 'callback',
			query: 'code=1'
		});
		expect(urlComponents('Arcane://oidc/callback?code=a%20b&state#x')).toMatchObject({
			scheme: 'Arcane',
			host: 'oidc',
			path: '/callback',
			queryItems: [{ name: 'code', value: 'a b' }, { name: 'state' }],
			fragment: 'x'
		});
		expect(urlComponents('arcane://oidc?code=%')).toBeUndefined();
	});
});

describe('percent encoding', () => {
	it('keeps the characters each part allows', () => {
		expect(encodePathSegment("a/b c:@$&+,;=!'()*?#%é")).toBe(
			"a%2Fb%20c:@$&+,;=!'()*%3F%23%25%C3%A9"
		);
		expect(appendingAPIPath('https://arcane.test/base?x=1#y', '/images/a:b c/')).toBe(
			'https://arcane.test/base/api/images/a:b%20c?x=1'
		);
		expect(withQueryItems('https://arcane.test/', [{ name: 'q', value: ':/@,$;?&=+ %3A😀' }])).toBe(
			'https://arcane.test/?q=:/@,$;?%26%3D%2B%20%253A%F0%9F%98%80'
		);
	});
});

describe('lastPathComponent', () => {
	it('returns the decoded file name', () => {
		expect(lastPathComponent('file:///tmp/my%20image.tar?x=/a#/b')).toBe('my image.tar');
		expect(lastPathComponent('file:///tmp/folder//')).toBe('folder');
		expect(lastPathComponent('100%.tar')).toBe('100%.tar');
		expect(lastPathComponent('')).toBe('');
	});
});
