import { describe, expect, it } from 'vite-plus/test';

import { authenticatorAppURL, normalizedTOTPCode } from '../auth/totp';

describe('normalizedTOTPCode', () => {
	it('accepts six digits with the spacing authenticator apps show', () => {
		expect(normalizedTOTPCode('123456')).toBe('123456');
		expect(normalizedTOTPCode(' 123 456 ')).toBe('123456');
		expect(normalizedTOTPCode('012\u00a0345')).toBe('012345');
	});

	it('rejects anything that would waste an attempt', () => {
		for (const text of ['', '12345', '1234567', '12345a', 'ABCD-EFGH'])
			expect(normalizedTOTPCode(text)).toBeUndefined();
	});
});

describe('authenticatorAppURL', () => {
	it('escapes usernames that contain URL characters', () => {
		const url = new URL(authenticatorAppURL('kyle+ops@example.com/a?b', 'JBSWY3DPEHPK3PXP'));
		expect(decodeURIComponent(url.pathname)).toContain('Arcane:kyle+ops@example.com/a?b');
		expect(url.searchParams.get('secret')).toBe('JBSWY3DPEHPK3PXP');
		expect(url.searchParams.get('issuer')).toBe('Arcane');
	});
});
