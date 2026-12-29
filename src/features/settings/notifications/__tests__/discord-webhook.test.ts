import { describe, expect, it } from 'vite-plus/test';

import { NotificationConfiguration } from '@/sdk/models/notification/Notification';

import { discordThreadNote, discordWebhookError, parseDiscordWebhookURL } from '../discord-webhook';
import {
	hasStoredCredential,
	NotificationProviderFormState,
	withDiscordWebhook
} from '../notification-provider-models';

const webhookID = '123456789012345678';
const token = 'aB3-dE6_gH9';
const path = `webhooks/${webhookID}/${token}`;

describe('parseDiscordWebhookURL', () => {
	it.each([
		`https://discord.com/api/${path}`,
		`https://discordapp.com/api/${path}`,
		`https://ptb.discord.com/api/${path}`,
		`https://canary.discord.com/api/${path}`,
		`https://canary.discordapp.com/api/${path}`,
		`https://discord.com/api/v10/${path}`,
		`https://discord.com/api/${path}/`,
		`https://discord.com/api/${path}?wait=true`,
		`  https://discord.com/api/${path}\n`
	])('reads %j', (url) => {
		expect(parseDiscordWebhookURL(url)).toEqual({ webhookID, token, threadID: undefined });
	});

	it('reads the thread ID', () => {
		const url = `https://discord.com/api/${path}?thread_id=42`;
		expect(parseDiscordWebhookURL(url)).toEqual({ webhookID, token, threadID: '42' });
		expect(discordThreadNote(url)).toBeDefined();
		expect(discordThreadNote(`https://discord.com/api/${path}`)).toBeUndefined();
	});

	it.each([
		'',
		webhookID,
		'https://discord.com',
		`https://discord.com/api/webhooks/${webhookID}`,
		`https://discord.com/api/webhooks/name/${token}`,
		`https://discord.com/api/${path}/messages/1`,
		`https://discord.com/${path}`,
		`https://example.com/api/${path}`,
		`https://discord.com.example.com/api/${path}`,
		`https://notdiscord.com/api/${path}`,
		'https://hooks.slack.com/services/T0/B0/abc'
	])('rejects %j', (url) => {
		expect(parseDiscordWebhookURL(url)).toBeUndefined();
	});
});

describe('Discord provider form', () => {
	const existing = {
		id: 1,
		enabled: true,
		config: NotificationConfiguration.decode('discord', { webhookId: '1', token: '' })
	};
	const configured = (webhookURL: string, settings?: typeof existing) => {
		const state = { ...NotificationProviderFormState.make('discord', settings), webhookURL };
		const resolved = withDiscordWebhook(state);
		return (
			resolved &&
			NotificationConfiguration.encode(
				NotificationProviderFormState.configuration(resolved, 'discord')
			)
		);
	};

	it('sends the ID and token from the pasted URL', () => {
		const url = `https://discord.com/api/${path}`;
		expect(configured(url)).toMatchObject({ webhookId: webhookID, token });
		expect(configured(url, existing)).toMatchObject({ webhookId: webhookID, token });
	});

	it('keeps the stored webhook when the field is untouched', () => {
		const config = configured('', existing);
		expect(config).toMatchObject({ webhookId: '1' });
		expect(config?.token).toBeUndefined();
	});

	it('rejects a URL that is not a Discord webhook without echoing it', () => {
		expect(configured(`https://example.com/api/${path}`, existing)).toBeUndefined();
		expect(discordWebhookError).not.toContain(token);
	});

	it('requires a URL until a webhook is stored', () => {
		const blank = NotificationProviderFormState.make('discord', undefined);
		const stored = NotificationProviderFormState.make('discord', existing);
		const isValid = (state: NotificationProviderFormState, hasStored = false) =>
			NotificationProviderFormState.isValid(state, 'discord', hasStored);
		expect(isValid(blank)).toBe(false);
		expect(isValid({ ...blank, webhookURL: '  ' })).toBe(false);
		expect(isValid({ ...blank, webhookURL: 'anything' })).toBe(true);
		expect(isValid(stored, hasStoredCredential(existing))).toBe(true);
		expect(isValid(stored)).toBe(false);
	});
});
