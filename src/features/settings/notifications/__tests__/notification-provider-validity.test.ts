import { describe, expect, it } from 'vite-plus/test';

import { NotificationConfiguration } from '@/sdk/models/notification/Notification';

import {
	hasStoredCredential,
	NotificationProviderFormState
} from '../notification-provider-models';

const settings = (config: NotificationConfiguration) => ({ id: 1, enabled: true, config });

describe('stored notification credentials', () => {
	it.each([
		['slack', NotificationConfiguration.decode('slack', { token: '' })],
		['googlechat', NotificationConfiguration.decode('googlechat', { webhookUrl: '' })]
	] as const)('accepts a blank %s credential when the server keeps one', (provider, config) => {
		const existing = settings(config);
		const state = NotificationProviderFormState.make(provider, existing);
		expect(NotificationProviderFormState.isValid(state, provider)).toBe(false);
		expect(
			NotificationProviderFormState.isValid(state, provider, hasStoredCredential(existing))
		).toBe(true);
	});

	it('still requires a credential when none is stored', () => {
		expect(hasStoredCredential(undefined)).toBe(false);
		expect(hasStoredCredential(settings(NotificationConfiguration.decode('slack', {})))).toBe(
			false
		);
	});
});
