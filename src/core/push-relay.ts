export type PushPlatform = 'apns' | 'fcm';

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
	return status === 400 && /^platform ".*" is not supported$/.test(message);
}
