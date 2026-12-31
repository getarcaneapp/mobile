import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';
import { KeyboardController } from 'react-native-keyboard-controller';

import { authenticatorAppURL, normalizedTOTPCode } from '@/core/auth/totp';
import { friendlyErrorMessage } from '@/core/errors';
import { parseURL } from '@/sdk/client/url';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads } from '../shared/settings-routes';
import type { AuthenticatorSetupPayload } from './use-passkeys-mfa';

type SetupOutcome = { codes: string[] } | { message: string };

async function finishSetup(ceremonyId: string, code: string): Promise<SetupOutcome> {
	const client = useClientManager.getState().client;
	if (!client) return { message: 'No server configured' };
	try {
		return await client.passkeys.finishTOTPEnrollment({ ceremonyId, code });
	} catch (error) {
		return { message: friendlyErrorMessage(error) };
	}
}

export function useAuthenticatorSetup() {
	const router = useRouter();
	const { payload: token } = useLocalSearchParams<{ payload?: string }>();
	const enrollment = settingsPayloads.usePayload<AuthenticatorSetupPayload>(token)?.enrollment;
	const username = useClientManager((s) => s.currentUser?.username ?? '');
	const isUnencrypted = useClientManager(
		(s) => parseURL(s.parsedServerURL ?? '')?.scheme === 'http'
	);
	const [code, setCode] = useState('');
	const [isVerifying, setIsVerifying] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [recoveryCodes, setRecoveryCodes] = useState<string[]>();
	const enteredCode = normalizedTOTPCode(code);

	const close = () => {
		if (router.canGoBack()) router.back();
	};

	const verify = async () => {
		if (!enrollment || enteredCode === undefined || isVerifying) return;
		void KeyboardController.dismiss();
		setIsVerifying(true);
		setErrorMessage(undefined);
		const outcome = await finishSetup(enrollment.ceremonyId, enteredCode);
		setIsVerifying(false);
		if ('message' in outcome) {
			setErrorMessage(outcome.message);
			return;
		}
		if (outcome.codes.length > 0) {
			setRecoveryCodes(outcome.codes);
			return;
		}
		showToast(Toasts.success('Authenticator app added'));
		close();
	};

	return {
		enrollment,
		qrCodeURI: `data:image/png;base64,${enrollment?.qrCode ?? ''}`,
		unencryptedWarning: isUnencrypted
			? 'This connection is not encrypted, so others on the network could read this key. If you can, set it up over HTTPS or a VPN.'
			: undefined,
		code,
		setCode,
		isVerifying,
		verifyDisabled: enteredCode === undefined || isVerifying,
		errorMessage,
		recoveryCodes,
		close,
		verify: () => void verify(),
		openAuthenticatorApp: () => {
			if (!enrollment) return;
			void Linking.openURL(authenticatorAppURL(username, enrollment.secret)).catch(() =>
				showToast(Toasts.error('No authenticator app found'))
			);
		},
		copySetupKey: () => {
			if (!enrollment) return;
			void Clipboard.setStringAsync(enrollment.secret);
			showToast(Toasts.copied('Setup key copied'));
		}
	};
}
