import { useState } from 'react';
import { KeyboardController } from 'react-native-keyboard-controller';

import { normalizedTOTPCode } from '@/core/auth/totp';
import { withCleanup } from '@/core/with-cleanup';

import type { StepUpSheetProps } from './step-up-sheet.types';

export function useStepUpSheet({
	allowsPassword,
	allowsPasskey,
	authenticateWithPassword,
	authenticateWithPasskey,
	authenticateWithCode
}: StepUpSheetProps) {
	const [password, setPassword] = useState('');
	const [code, setCode] = useState('');
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();

	const run = async (work: () => Promise<string | undefined>) => {
		void KeyboardController.dismiss();
		setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				setErrorMessage(await work());
			},
			() => setIsLoading(false)
		);
	};

	const enteredCode = normalizedTOTPCode(code);

	return {
		password,
		setPassword,
		code,
		setCode,
		isLoading,
		errorMessage,
		passwordDisabled: password === '' || isLoading,
		codeDisabled: enteredCode === undefined || isLoading,
		codeFooter:
			allowsPassword || allowsPasskey
				? undefined
				: 'Lost your authenticator app? Ask an admin to run "arcane admin reset-mfa" for your account.',
		submitPassword: () => void run(() => authenticateWithPassword(password)),
		submitPasskey: () => void run(authenticateWithPasskey),
		submitCode: () => {
			if (enteredCode !== undefined) void run(() => authenticateWithCode(enteredCode));
		}
	};
}
