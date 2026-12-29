import { consistsOf, isAsciiAlphanumeric, isDigits } from '@/core/text';

export type DiscordWebhook = { webhookID: string; token: string; threadID?: string };

export const discordWebhookError =
	'Enter the full Discord webhook URL, like https://discord.com/api/webhooks/….';

const webhookHosts = ['', 'ptb.', 'canary.'].flatMap((channel) => [
	`${channel}discord.com`,
	`${channel}discordapp.com`
]);

const isAPIVersion = (segment: string) => segment.startsWith('v') && isDigits(segment.slice(1));

const isWebhookToken = (value: string) =>
	consistsOf(
		value,
		(character) => isAsciiAlphanumeric(character) || character === '-' || character === '_'
	);

function parsedURL(value: string): URL | undefined {
	try {
		return new URL(value);
	} catch {
		return undefined;
	}
}

export function parseDiscordWebhookURL(value: string): DiscordWebhook | undefined {
	const url = parsedURL(value.trim());
	if (!url || url.protocol !== 'https:' || !webhookHosts.includes(url.hostname)) return undefined;
	const segments = url.pathname.split('/').filter((segment) => segment !== '');
	if (isAPIVersion(segments[1] ?? '')) segments.splice(1, 1);
	const [api, webhooks, webhookID = '', token = '', ...rest] = segments;
	if (api !== 'api' || webhooks !== 'webhooks' || rest.length > 0) return undefined;
	if (!isDigits(webhookID) || !isWebhookToken(token)) return undefined;
	return { webhookID, token, threadID: url.searchParams.get('thread_id') || undefined };
}

export const discordThreadNote = (value: string) =>
	parseDiscordWebhookURL(value)?.threadID === undefined
		? undefined
		: 'Arcane can’t post to a thread. Messages go to the webhook’s channel.';
