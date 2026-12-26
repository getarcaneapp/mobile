import type { PushCredentials, PushServerBinding } from '@/stores/push-notification-coordinator';

export type PushPlatform = 'apns' | 'fcm';

export type PushInstallation = { installationId: string; installationSecret: string };
export type PushPairing = { recipientId: string; channelId: string };

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string | undefined {
	return typeof value === 'string' && value !== '' ? value : undefined;
}

export function decodePushInstallation(raw: unknown): PushInstallation | undefined {
	if (!isRecord(raw)) return undefined;
	const installationId = text(raw.installationId);
	const installationSecret = text(raw.installationSecret);
	return installationId && installationSecret ? { installationId, installationSecret } : undefined;
}

export function decodePushPairing(raw: unknown): PushPairing | undefined {
	if (!isRecord(raw)) return undefined;
	const recipientId = text(raw.recipientId);
	const channelId = text(raw.channelId);
	return recipientId && channelId ? { recipientId, channelId } : undefined;
}

export function decodePushCredentials(raw: unknown): PushCredentials | undefined {
	const installation = decodePushInstallation(raw);
	if (!installation || !isRecord(raw) || typeof raw.relayURL !== 'string') return undefined;
	const bindings: Record<string, PushServerBinding> = {};
	for (const [origin, value] of Object.entries(isRecord(raw.bindings) ? raw.bindings : {})) {
		const pairing = decodePushPairing(value);
		const deviceId = isRecord(value) ? text(value.deviceId) : undefined;
		if (pairing && deviceId) bindings[origin] = { ...pairing, deviceId };
	}
	return {
		...installation,
		relayURL: raw.relayURL,
		deviceToken: text(raw.deviceToken) ?? '',
		apnsEnvironment: text(raw.apnsEnvironment) ?? '',
		bindings
	};
}

export function relayError(raw: unknown): { code?: unknown; message?: string } {
	const error = isRecord(raw) && isRecord(raw.error) ? raw.error : {};
	return {
		code: error.code,
		message: typeof error.message === 'string' ? error.message : undefined
	};
}

export const androidPushChannelID = 'arcane';

export function pushPlatformFor(os: string): PushPlatform | undefined {
	if (os === 'ios') return 'apns';
	if (os === 'android') return 'fcm';
	return undefined;
}

export function installationRequestBody(
	platform: PushPlatform,
	deviceToken: string,
	apnsEnvironment: string,
	appVersion: string
): Record<string, string> {
	return platform === 'fcm'
		? { platform, deviceToken, appVersion }
		: { platform, apnsEnvironment, deviceToken, appVersion };
}

export function tokenUpdateBody(
	platform: PushPlatform,
	deviceToken: string,
	apnsEnvironment: string
): Record<string, string> {
	return platform === 'fcm' ? { deviceToken } : { deviceToken, apnsEnvironment };
}

export class InvalidPushInstallation extends Error {
	constructor() {
		super('Push registration expired. Turn notifications on again.');
	}
}

export function isInvalidInstallation(status: number, code: unknown, message: string) {
	return status === 401 && code === 'unauthorized' && message === 'invalid installation credential';
}

export async function pairPushInstallation<Installation, Result>(
	ensure: (replace: boolean) => Promise<Installation>,
	getToken: () => Promise<string>,
	pair: (installation: Installation, body: { pairingToken: string }) => Promise<Result>,
	hasSavedInstallation: boolean
) {
	const attempt = async (replace: boolean) => {
		const creds = await ensure(replace);
		const pairingToken = await getToken();
		const paired = await pair(creds, { pairingToken });
		return { creds, paired };
	};
	try {
		return await attempt(false);
	} catch (error) {
		if (!hasSavedInstallation || !(error instanceof InvalidPushInstallation)) throw error;
		return attempt(true);
	}
}

export function isUnsupportedPlatformError(status: number, message: string): boolean {
	const prefix = 'platform "';
	return (
		status === 400 &&
		message.startsWith(prefix) &&
		message.slice(prefix.length).endsWith('" is not supported')
	);
}
