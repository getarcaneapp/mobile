import { parseWholeNumber } from '@/core/text';
import type { SystemColorName } from '@/theme/colors';
import {
	EmailAuthMode,
	EmailTLSMode,
	NotificationConfiguration,
	NotificationEvents,
	NotificationProvider,
	type NotificationSettings,
	type NotificationTestType
} from '@/sdk/models/notification/Notification';

import { parseDiscordWebhookURL } from './discord-webhook';

export const providerDisplayName: Record<NotificationProvider, string> = {
	discord: 'Discord',
	email: 'Email',
	telegram: 'Telegram',
	signal: 'Signal',
	slack: 'Slack',
	ntfy: 'Ntfy',
	pushover: 'Pushover',
	gotify: 'Gotify',
	matrix: 'Matrix',
	googlechat: 'Google Chat',
	generic: 'Generic'
};

export const providerSystemImage: Record<NotificationProvider, string> = {
	discord: 'bubble.left.fill',
	email: 'envelope.fill',
	telegram: 'paperplane.fill',
	signal: 'lock.fill',
	slack: 'number',
	ntfy: 'bell.fill',
	pushover: 'iphone.radiowaves.left.and.right',
	gotify: 'arrow.up.message.fill',
	matrix: 'square.grid.3x3.fill',
	googlechat: 'message.fill',
	generic: 'link'
};

export const providerIconColor: Record<NotificationProvider, SystemColorName> = {
	discord: 'indigo',
	email: 'blue',
	telegram: 'cyan',
	signal: 'blue',
	slack: 'purple',
	ntfy: 'green',
	pushover: 'teal',
	gotify: 'orange',
	matrix: 'green',
	googlechat: 'blue',
	generic: 'gray'
};

export function notificationProviders(supportsPost26Features: boolean): NotificationProvider[] {
	return NotificationProvider.allCases.filter(
		(provider) => provider !== 'googlechat' || supportsPost26Features
	);
}

export const testTypeDisplayName: Record<NotificationTestType, string> = {
	simple: 'Simple',
	'image-update': 'Image Update',
	'batch-image-update': 'Batch Image Update',
	'vulnerability-found': 'Vulnerability Found',
	'prune-report': 'Prune Report',
	'auto-heal': 'Auto-Heal',
	'metrics-alert': 'Metrics Alert',
	'container-event': 'Container Crash',
	'deployment-successful': 'Deployment Successful',
	'deployment-failed': 'Deployment Failed'
};

let nextRowID = 0;
const makeRowID = () => `row-${nextRowID++}`;

export type StableStringRow = { id: string; value: string };
export type StableHeaderRow = { id: string; name: string; value: string };

export const StableStringRow = {
	make: (value = ''): StableStringRow => ({ id: makeRowID(), value })
};

export const StableHeaderRow = {
	make: (name = '', value = ''): StableHeaderRow => ({
		id: makeRowID(),
		name,
		value
	})
};

export type EventSubscriptions = NotificationEvents;

export type NotificationProviderFormState = {
	enabled: boolean;
	events: EventSubscriptions;

	webhookID: string;
	webhookURL: string;
	token: string;
	username: string;
	password: string;
	title: string;
	host: string;
	port: string;
	path: string;
	priority: string;
	disableTLS: boolean;
	disableTLSVerification: boolean;

	avatarURL: string;

	smtpUsername: string;
	fromAddress: string;
	tlsMode: string;
	authMode: string;
	recipients: StableStringRow[];

	preview: boolean;
	notification: boolean;
	parseMode: string;

	user: string;
	source: string;

	botName: string;
	icon: string;
	color: string;
	channel: string;
	threadTS: string;

	topic: string;
	tags: StableStringRow[];
	cache: boolean;
	firebase: boolean;

	devices: StableStringRow[];

	insecureSkipVerify: boolean;
	useHeader: boolean;

	rooms: string;

	method: string;
	contentType: string;
	titleKey: string;
	messageKey: string;
	headers: StableHeaderRow[];
	successBodyContains: string;
	payloadTemplate: string;
};

const blankState = (): NotificationProviderFormState => ({
	enabled: false,
	events: NotificationEvents.make(),
	webhookID: '',
	webhookURL: '',
	token: '',
	username: '',
	password: '',
	title: '',
	host: '',
	port: '',
	path: '',
	priority: '0',
	disableTLS: false,
	disableTLSVerification: false,
	avatarURL: '',
	smtpUsername: '',
	fromAddress: '',
	tlsMode: EmailTLSMode.starttls,
	authMode: EmailAuthMode.auto,
	recipients: [],
	preview: true,
	notification: true,
	parseMode: '',
	user: '',
	source: '',
	botName: '',
	icon: '',
	color: '',
	channel: '',
	threadTS: '',
	topic: '',
	tags: [],
	cache: true,
	firebase: true,
	devices: [],
	insecureSkipVerify: false,
	useHeader: false,
	rooms: '',
	method: 'POST',
	contentType: 'application/json',
	titleKey: 'title',
	messageKey: 'message',
	headers: [],
	successBodyContains: '',
	payloadTemplate: ''
});

const eventsOf = (events: NotificationEvents | undefined): EventSubscriptions => ({
	...(events ?? NotificationEvents.defaults)
});
const rowsOf = (values: string[] | undefined) =>
	(values ?? []).map((value) => StableStringRow.make(value));

function nilIfEmpty(value: string): string | undefined {
	const trimmed = value.trim();
	return trimmed === '' ? undefined : trimmed;
}

const listOrNil = (values: string[]) => (values.length === 0 ? undefined : values);

export function rowValues(rows: StableStringRow[]): string[] {
	return rows.map((row) => row.value.trim()).filter((value) => value !== '');
}

function headerDictionary(rows: StableHeaderRow[]): Record<string, string> {
	const result: Record<string, string> = {};
	for (const row of rows) {
		const name = row.name.trim();
		if (name === '') continue;
		result[name] = row.value;
	}
	return result;
}

const localizedStandardCompare = (lhs: string, rhs: string) =>
	lhs.localeCompare(rhs, undefined, { numeric: true, sensitivity: 'base' });

export function hasStoredCredential(existing: NotificationSettings | undefined): boolean {
	const config = existing?.config;
	if (config?.kind === 'discord') return config.value.token !== undefined;
	if (config?.kind === 'slack') return config.value.token !== undefined;
	if (config?.kind === 'googlechat') return config.value.webhookUrl !== undefined;
	return false;
}

export const keepsDiscordWebhook = (
	state: Pick<NotificationProviderFormState, 'webhookID' | 'token'>,
	hasStoredCredential: boolean
) => state.webhookID !== '' && (state.token !== '' || hasStoredCredential);

export function withDiscordWebhook(
	state: NotificationProviderFormState
): NotificationProviderFormState | undefined {
	if (state.webhookURL.trim() === '') return state;
	const webhook = parseDiscordWebhookURL(state.webhookURL);
	return webhook && { ...state, webhookID: webhook.webhookID, token: webhook.token };
}

export const NotificationProviderFormState = {
	make(
		provider: NotificationProvider,
		existing: NotificationSettings | undefined
	): NotificationProviderFormState {
		const state = blankState();
		switch (provider) {
			case 'email':
				state.port = '587';
				break;
			case 'signal':
				state.port = '8080';
				break;
			case 'ntfy':
				state.host = 'ntfy.sh';
				state.port = '0';
				state.priority = 'default';
				break;
			case 'pushover':
			case 'gotify':
				state.priority = '0';
				break;
			case 'discord':
			case 'telegram':
			case 'slack':
			case 'matrix':
			case 'googlechat':
			case 'generic':
				break;
		}
		if (!existing) return state;
		state.enabled = existing.enabled;

		const config = existing.config;
		switch (config.kind) {
			case 'discord': {
				const c = config.value;
				state.webhookID = c.webhookId;
				state.token = c.token ?? '';
				state.username = c.username ?? '';
				state.avatarURL = c.avatarUrl ?? '';
				state.events = eventsOf(c.events);
				break;
			}
			case 'email': {
				const c = config.value;
				state.host = c.smtpHost;
				state.port = String(c.smtpPort);
				state.smtpUsername = c.smtpUsername;
				state.password = c.smtpPassword ?? '';
				state.fromAddress = c.fromAddress;
				state.recipients = rowsOf(c.toAddresses);
				state.tlsMode = c.tlsMode;
				state.authMode = c.authMode ?? EmailAuthMode.auto;
				state.events = eventsOf(c.events);
				break;
			}
			case 'telegram': {
				const c = config.value;
				state.token = c.botToken ?? '';
				state.recipients = rowsOf(c.chatIds);
				state.preview = c.preview;
				state.notification = c.notification;
				state.parseMode = c.parseMode ?? '';
				state.title = c.title ?? '';
				state.events = eventsOf(c.events);
				break;
			}
			case 'signal': {
				const c = config.value;
				state.host = c.host;
				state.port = String(c.port);
				state.user = c.user ?? '';
				state.password = c.password ?? '';
				state.token = c.token ?? '';
				state.source = c.source;
				state.recipients = rowsOf(c.recipients);
				state.disableTLS = c.disableTls;
				state.events = eventsOf(c.events);
				break;
			}
			case 'slack': {
				const c = config.value;
				state.token = c.token ?? '';
				state.botName = c.botName ?? '';
				state.icon = c.icon ?? '';
				state.color = c.color ?? '';
				state.title = c.title ?? '';
				state.channel = c.channel ?? '';
				state.threadTS = c.threadTs ?? '';
				state.events = eventsOf(c.events);
				break;
			}
			case 'ntfy': {
				const c = config.value;
				state.host = c.host;
				state.port = String(c.port);
				state.topic = c.topic;
				state.username = c.username ?? '';
				state.password = c.password ?? '';
				state.title = c.title ?? '';
				state.priority = c.priority ?? 'default';
				state.tags = rowsOf(c.tags);
				state.icon = c.icon ?? '';
				state.cache = c.cache;
				state.firebase = c.firebase;
				state.disableTLS = c.disableTls;
				state.disableTLSVerification = c.disableTlsVerification;
				state.events = eventsOf(c.events);
				break;
			}
			case 'pushover': {
				const c = config.value;
				state.token = c.token ?? '';
				state.user = c.user;
				state.devices = rowsOf(c.devices);
				state.priority = String(c.priority);
				state.title = c.title ?? '';
				state.events = eventsOf(c.events);
				break;
			}
			case 'gotify': {
				const c = config.value;
				state.host = c.host;
				state.port = c.port === undefined ? '' : String(c.port);
				state.token = c.token ?? '';
				state.path = c.path ?? '';
				state.priority = c.priority === undefined ? '0' : String(c.priority);
				state.title = c.title ?? '';
				state.disableTLS = c.disableTls;
				state.insecureSkipVerify = c.insecureSkipVerify;
				state.useHeader = c.useHeader;
				state.events = eventsOf(c.events);
				break;
			}
			case 'matrix': {
				const c = config.value;
				state.host = c.host;
				state.port = c.port === undefined ? '' : String(c.port);
				state.rooms = c.rooms;
				state.username = c.username ?? '';
				state.password = c.password ?? '';
				state.disableTLSVerification = c.disableTlsVerification;
				state.events = eventsOf(c.events);
				break;
			}
			case 'googlechat': {
				const c = config.value;
				state.webhookURL = c.webhookUrl ?? '';
				state.events = eventsOf(c.events);
				break;
			}
			case 'generic': {
				const c = config.value;
				state.webhookURL = c.webhookUrl;
				state.method = c.method ?? 'POST';
				state.contentType = c.contentType ?? 'application/json';
				state.titleKey = c.titleKey ?? 'title';
				state.messageKey = c.messageKey ?? 'message';
				state.headers = Object.entries(c.customHeaders ?? {})
					.sort(([lhs], [rhs]) => localizedStandardCompare(lhs, rhs))
					.map(([name, value]) => StableHeaderRow.make(name, value));
				state.disableTLS = c.disableTls;
				state.successBodyContains = c.successBodyContains ?? '';
				state.payloadTemplate = c.payloadTemplate ?? '';
				state.events = eventsOf(c.events);
				break;
			}
		}
		return state;
	},

	configuration(
		state: NotificationProviderFormState,
		provider: NotificationProvider,
		supportsPost26Features = true
	): NotificationConfiguration {
		const events = { ...state.events };
		switch (provider) {
			case 'discord':
				return NotificationConfiguration.discord({
					webhookId: state.webhookID,
					token: nilIfEmpty(state.token),
					username: nilIfEmpty(state.username),
					avatarUrl: nilIfEmpty(state.avatarURL),
					events
				});
			case 'email':
				return NotificationConfiguration.email({
					smtpHost: state.host,
					smtpPort: parseWholeNumber(state.port) ?? 0,
					smtpUsername: state.smtpUsername,
					smtpPassword: nilIfEmpty(state.password),
					fromAddress: state.fromAddress,
					toAddresses: rowValues(state.recipients),
					tlsMode: EmailTLSMode.allCases.find((mode) => mode === state.tlsMode) ?? 'starttls',
					authMode: EmailAuthMode.allCases.find((mode) => mode === state.authMode) ?? 'auto',
					events
				});
			case 'telegram':
				return NotificationConfiguration.telegram({
					botToken: nilIfEmpty(state.token),
					chatIds: rowValues(state.recipients),
					preview: state.preview,
					notification: state.notification,
					parseMode: nilIfEmpty(state.parseMode),
					title: nilIfEmpty(state.title),
					events
				});
			case 'signal':
				return NotificationConfiguration.signal({
					host: state.host,
					port: parseWholeNumber(state.port) ?? 0,
					user: nilIfEmpty(state.user),
					password: nilIfEmpty(state.password),
					token: nilIfEmpty(state.token),
					source: state.source,
					recipients: rowValues(state.recipients),
					disableTls: state.disableTLS,
					events
				});
			case 'slack':
				return NotificationConfiguration.slack({
					token: nilIfEmpty(state.token),
					botName: nilIfEmpty(state.botName),
					icon: nilIfEmpty(state.icon),
					color: nilIfEmpty(state.color),
					title: nilIfEmpty(state.title),
					channel: nilIfEmpty(state.channel),
					threadTs: nilIfEmpty(state.threadTS),
					events
				});
			case 'ntfy':
				return NotificationConfiguration.ntfy({
					host: state.host,
					port: parseWholeNumber(state.port) ?? 0,
					topic: state.topic,
					username: nilIfEmpty(state.username),
					password: nilIfEmpty(state.password),
					title: nilIfEmpty(state.title),
					priority: nilIfEmpty(state.priority),
					tags: listOrNil(rowValues(state.tags)),
					icon: nilIfEmpty(state.icon),
					cache: state.cache,
					firebase: state.firebase,
					disableTls: state.disableTLS,
					disableTlsVerification: state.disableTLSVerification,
					events
				});
			case 'pushover':
				return NotificationConfiguration.pushover({
					token: nilIfEmpty(state.token),
					user: state.user,
					devices: listOrNil(rowValues(state.devices)),
					priority: parseWholeNumber(state.priority) ?? 0,
					title: nilIfEmpty(state.title),
					events
				});
			case 'gotify':
				return NotificationConfiguration.gotify({
					host: state.host,
					port: parseWholeNumber(state.port),
					token: nilIfEmpty(state.token),
					path: nilIfEmpty(state.path),
					priority: parseWholeNumber(state.priority),
					title: nilIfEmpty(state.title),
					disableTls: state.disableTLS,
					insecureSkipVerify: state.insecureSkipVerify,
					useHeader: state.useHeader,
					events
				});
			case 'matrix':
				return NotificationConfiguration.matrix({
					host: state.host,
					port: parseWholeNumber(state.port),
					rooms: state.rooms,
					username: nilIfEmpty(state.username),
					password: nilIfEmpty(state.password),
					disableTlsVerification: state.disableTLSVerification,
					events
				});
			case 'googlechat':
				return NotificationConfiguration.googlechat({
					webhookUrl: nilIfEmpty(state.webhookURL),
					events
				});
			case 'generic': {
				const headers = headerDictionary(state.headers);
				return NotificationConfiguration.generic({
					webhookUrl: state.webhookURL,
					method: nilIfEmpty(state.method),
					contentType: supportsPost26Features ? nilIfEmpty(state.contentType) : undefined,
					titleKey: supportsPost26Features ? nilIfEmpty(state.titleKey) : undefined,
					messageKey: supportsPost26Features ? nilIfEmpty(state.messageKey) : undefined,
					customHeaders: Object.keys(headers).length === 0 ? undefined : headers,
					disableTls: state.disableTLS,
					events,
					successBodyContains: supportsPost26Features
						? nilIfEmpty(state.successBodyContains)
						: undefined,
					payloadTemplate: supportsPost26Features ? nilIfEmpty(state.payloadTemplate) : undefined
				});
			}
		}
	},

	isValid(
		state: NotificationProviderFormState,
		provider: NotificationProvider,
		hasStoredCredential = false
	): boolean {
		const hasPort = parseWholeNumber(state.port) !== undefined;
		switch (provider) {
			case 'discord':
				return state.webhookURL.trim() !== '' || keepsDiscordWebhook(state, hasStoredCredential);
			case 'email':
				return (
					state.host !== '' &&
					hasPort &&
					state.fromAddress !== '' &&
					rowValues(state.recipients).length > 0
				);
			case 'telegram':
				return rowValues(state.recipients).length > 0;
			case 'signal':
				return (
					state.host !== '' &&
					hasPort &&
					state.source !== '' &&
					rowValues(state.recipients).length > 0
				);
			case 'slack':
				return state.token !== '' || hasStoredCredential;
			case 'ntfy':
				return state.host !== '' && hasPort && state.topic !== '';
			case 'pushover':
				return state.user !== '';
			case 'gotify':
				return state.host !== '';
			case 'matrix':
				return state.host !== '' && state.rooms !== '';
			case 'googlechat':
				return state.webhookURL !== '' || hasStoredCredential;
			case 'generic':
				return state.webhookURL !== '';
		}
	},

	equals(lhs: NotificationProviderFormState, rhs: NotificationProviderFormState): boolean {
		return JSON.stringify(lhs) === JSON.stringify(rhs);
	}
} as const;
