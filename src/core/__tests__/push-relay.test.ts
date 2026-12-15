import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	installationRequestBody,
	InvalidPushInstallation,
	isInvalidInstallation,
	pairPushInstallation,
	isUnsupportedPlatformError,
	pushPlatformFor,
	tokenUpdateBody
} from '../push-relay';

describe('pushPlatformFor', () => {
	it('maps each OS to its push service', () => {
		assert.equal(pushPlatformFor('ios'), 'apns');
		assert.equal(pushPlatformFor('android'), 'fcm');
		assert.equal(pushPlatformFor('web'), undefined);
	});
});

describe('installationRequestBody', () => {
	it('sends the APNs environment for iOS', () => {
		assert.deepEqual(installationRequestBody('apns', 'abc123', 'sandbox', '1.0.0'), {
			platform: 'apns',
			apnsEnvironment: 'sandbox',
			deviceToken: 'abc123',
			appVersion: '1.0.0'
		});
	});

	it('leaves the APNs environment out for Android', () => {
		assert.deepEqual(installationRequestBody('fcm', 'tok:AbC_1-2', '', '1.0.0'), {
			platform: 'fcm',
			deviceToken: 'tok:AbC_1-2',
			appVersion: '1.0.0'
		});
	});
});

describe('tokenUpdateBody', () => {
	it('matches the installation platform', () => {
		assert.deepEqual(tokenUpdateBody('apns', 'abc123', 'production'), {
			deviceToken: 'abc123',
			apnsEnvironment: 'production'
		});
		assert.deepEqual(tokenUpdateBody('fcm', 'tok:AbC_1-2', ''), { deviceToken: 'tok:AbC_1-2' });
	});
});

describe('push pairing', () => {
	it('distinguishes a rejected installation from a rejected pairing signature', () => {
		assert.ok(isInvalidInstallation(401, 'unauthorized', 'invalid installation credential'));
		assert.ok(!isInvalidInstallation(401, 'bad_pairing_token', 'invalid installation credential'));
		assert.ok(!isInvalidInstallation(403, 'pq_signature_required', 'channel must use ml-dsa-87'));
	});

	it('replaces a stale installation once and forwards a fresh ML-DSA-87-sized token unchanged', async () => {
		const signature = '-_v7'.repeat(1542) + '-w';
		let issued = 0;
		const result = await pairPushInstallation(
			async (replace) => (replace ? 'new' : 'old'),
			async () => `arcane-pair-v1.payload${++issued}.${signature}`,
			async (installation, body) => {
				if (installation === 'old') throw new InvalidPushInstallation();
				return JSON.stringify(body);
			},
			true
		);
		assert.equal(result.creds, 'new');
		assert.equal(
			result.paired,
			JSON.stringify({ pairingToken: `arcane-pair-v1.payload2.${signature}` })
		);
	});

	it('bounds recovery when token rotation fails and the replacement is also rejected', async () => {
		const attempts: boolean[] = [];
		await assert.rejects(
			pairPushInstallation(
				async (replace) => {
					attempts.push(replace);
					if (!replace) throw new InvalidPushInstallation();
					return 'new';
				},
				async () => 'token',
				async () => {
					throw new InvalidPushInstallation();
				},
				true
			),
			InvalidPushInstallation
		);
		assert.deepEqual(attempts, [false, true]);
	});
});

describe('isUnsupportedPlatformError', () => {
	it('recognizes a relay without the platform enabled', () => {
		assert.equal(isUnsupportedPlatformError(400, 'platform "fcm" is not supported'), true);
		assert.equal(isUnsupportedPlatformError(400, 'deviceToken must be a hex string'), false);
		assert.equal(isUnsupportedPlatformError(500, 'platform "fcm" is not supported'), false);
	});
});
