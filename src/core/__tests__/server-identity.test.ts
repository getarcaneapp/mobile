import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { webSocketURL } from '@/sdk/client/url';

import {
	canonicalServerOrigin,
	escapedPathComponent,
	hostAndPort,
	isPublicIPAddress,
	isSameOrigin,
	normalizeServerURLInput,
	serverCacheIdentity
} from '../networking/server-identity';

describe('normalizeServerURLInput (configure(serverURL:))', () => {
	it('defaults to https and trims', () => {
		assert.equal(normalizeServerURLInput('  arcane.example.com  '), 'https://arcane.example.com');
	});
	it('defaults to http for local network hosts', () => {
		assert.equal(normalizeServerURLInput('192.168.1.25'), 'http://192.168.1.25');
		assert.equal(normalizeServerURLInput('10.0.0.5:3552'), 'http://10.0.0.5:3552');
		assert.equal(normalizeServerURLInput('localhost:3552'), 'http://localhost:3552');
		assert.equal(normalizeServerURLInput('nas.local:3552'), 'http://nas.local:3552');
		assert.equal(normalizeServerURLInput('docker'), 'http://docker');
		assert.equal(normalizeServerURLInput('[fd00::1]:3552'), 'http://[fd00::1]:3552');
	});
	it('keeps https for public hosts and explicit schemes', () => {
		assert.equal(normalizeServerURLInput('8.8.8.8'), 'https://8.8.8.8');
		assert.equal(normalizeServerURLInput('https://192.168.1.25'), 'https://192.168.1.25');
	});
	it('lowercases an explicit scheme so WebSocket addresses can be derived', () => {
		assert.equal(normalizeServerURLInput('HTTP://10.0.0.5:3552'), 'http://10.0.0.5:3552');
		assert.equal(
			webSocketURL(normalizeServerURLInput('HTTPS://arcane.example.com') ?? ''),
			'wss://arcane.example.com'
		);
	});
	it('accepts an address copied from the browser', () => {
		assert.equal(
			normalizeServerURLInput('https://arcane.example.com/login?redirect=%2Fcontainers'),
			'https://arcane.example.com'
		);
		assert.equal(normalizeServerURLInput('nas.local:3552/dashboard'), 'http://nas.local:3552');
		assert.equal(
			normalizeServerURLInput('https://h.example/arcane/login'),
			'https://h.example/arcane'
		);
	});
	it('keeps sub-paths and an explicit API path', () => {
		assert.equal(normalizeServerURLInput('https://h.example/arcane/'), 'https://h.example/arcane/');
		assert.equal(normalizeServerURLInput('https://h.example/api'), 'https://h.example/api');
	});
	it('keeps an international host name as typed so saved sign-ins still match', () => {
		assert.equal(normalizeServerURLInput('https://müller.example'), 'https://müller.example');
	});
	it('ignores a scheme inside the query', () => {
		assert.equal(
			normalizeServerURLInput('nas.local:3552/login?redirect=https://h.example'),
			'http://nas.local:3552'
		);
	});
	it('drops credentials embedded in the address', () => {
		assert.equal(normalizeServerURLInput('https://user:pw@h.example'), 'https://h.example');
	});
	it('brackets a bare IPv6 address', () => {
		assert.equal(normalizeServerURLInput('fd00::5'), 'http://[fd00::5]');
	});
	it('rejects other schemes and impossible ports', () => {
		assert.equal(normalizeServerURLInput('ftp://h.example'), undefined);
		assert.equal(normalizeServerURLInput('h.example:99999'), undefined);
		assert.equal(normalizeServerURLInput('http://fd00::5'), undefined);
	});
	it('rejects an IPv6 address with too many groups', () => {
		assert.equal(normalizeServerURLInput('1:2:3:4:5:6:7:8:9::'), undefined);
	});
	it('rejects input without a host or with spaces', () => {
		assert.equal(normalizeServerURLInput(''), undefined);
		assert.equal(normalizeServerURLInput('https://'), undefined);
		assert.equal(normalizeServerURLInput('my server.local'), undefined);
	});
});

describe('canonicalServerOrigin', () => {
	it('spells out the default port and strips trailing slashes', () => {
		assert.equal(
			canonicalServerOrigin('https://Arcane.Example.com./'),
			'https://arcane.example.com:443'
		);
		assert.equal(canonicalServerOrigin('http://host/base//'), 'http://host:80/base');
	});
	it('rejects non-http schemes', () => {
		assert.equal(canonicalServerOrigin('ftp://host'), undefined);
	});
});

describe('serverCacheIdentity', () => {
	it('always ends in a slash with the effective port', () => {
		assert.equal(serverCacheIdentity('https://Host'), 'https://host:443/');
		assert.equal(serverCacheIdentity('http://host:8080/arcane'), 'http://host:8080/arcane/');
	});
});

describe('isSameOrigin', () => {
	it('treats default ports and trailing dots as equal', () => {
		assert.ok(isSameOrigin('https://host./a', 'https://HOST:443/b'));
		assert.ok(!isSameOrigin('https://host', 'http://host'));
		assert.ok(!isSameOrigin('https://host:8443', 'https://host'));
	});
});

describe('misc', () => {
	it("escapes path components like urlPathAllowed minus '/'", () => {
		assert.equal(escapedPathComponent('a b/c'), 'a%20b%2Fc');
		assert.equal(escapedPathComponent('user@x'), 'user@x');
	});
	it('formats host and port', () => {
		assert.equal(hostAndPort('https://demo.example.com:8443/x'), 'demo.example.com:8443');
	});
	it('classifies public addresses', () => {
		assert.ok(isPublicIPAddress('8.8.8.8'));
		assert.ok(!isPublicIPAddress('192.168.1.2'));
		assert.ok(!isPublicIPAddress('100.64.0.1'));
		assert.ok(!isPublicIPAddress('fd00::1'));
		assert.ok(!isPublicIPAddress('::ffff:10.0.0.1'));
		assert.ok(isPublicIPAddress('2606:4700::1111'));
	});
});
