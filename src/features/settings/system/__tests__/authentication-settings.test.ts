import { describe, expect, it, vi } from 'vite-plus/test';

import { authenticationSettingsBody, formFromSettings } from '../use-authentication-settings';

vi.mock('@/core/networking/use-cached-client', () => ({}));
vi.mock('@/stores/client-manager', () => ({}));
vi.mock('@/stores/environments-store', () => ({}));
vi.mock('@/ui/components/use-unsaved-changes', () => ({}));
vi.mock('@/ui/toast', () => ({}));
vi.mock('@/ui/components/settings-form.types', () => ({}));
vi.mock('../../shared/settings-routes', () => ({}));

describe('authentication settings', () => {
	const loaded = formFromSettings({ oidcEnabled: 'true', oidcClientSecret: 'XXXXXXXXXX' });

	it('never loads the masked client secret or sends it back', () => {
		expect(loaded.oidcClientSecret).toBe('');
		const body = authenticationSettingsBody({ ...loaded, authLocalEnabled: true }, loaded);
		expect(body).not.toHaveProperty('oidcClientSecret');
	});

	it('sends a client secret the user typed', () => {
		const body = authenticationSettingsBody({ ...loaded, oidcClientSecret: ' new ' }, loaded);
		expect(body.oidcClientSecret).toBe('new');
	});
});
