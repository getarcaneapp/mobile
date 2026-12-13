import { useEffect, useState } from 'react';

import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { SystemBackupRecoveryKeyCheck } from '@/sdk/models/backup/SystemBackupRecoveryKeyCheck';
import { useClientManager } from '@/stores/client-manager';

import {
	backupRequestScope,
	useAliveRef,
	useBackupSessionScope,
	useGlobalPermissions
} from './backup-scope';
import { recoveryKeyCheckSummary } from './backup-storage';

type VerifyOutcome =
	| { kind: 'checked'; check: SystemBackupRecoveryKeyCheck }
	| { kind: 'error'; message: string }
	| { kind: 'cancelled' };

async function verifyKey(
	client: ArcaneClient,
	recoveryKey: string,
	scope: { check(): void }
): Promise<VerifyOutcome> {
	try {
		const check = await client.systemBackups.verifyRecoveryKey({ request: { recoveryKey } });
		scope.check();
		return { kind: 'checked', check };
	} catch (error) {
		if (isCancellation(error)) return { kind: 'cancelled' };
		if (isArcaneError(error, 'notFound'))
			return { kind: 'error', message: 'Update Arcane to verify recovery keys from the app.' };
		return { kind: 'error', message: friendlyErrorMessage(error) };
	}
}

export function useRecoveryKeyVerify() {
	const client = useClientManager((s) => s.client);
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const permissions = useGlobalPermissions();
	const canVerify = permissions.isGlobalAdmin && permissions.has('system-backups:recovery-key');
	const alive = useAliveRef();
	useBackupSessionScope();
	const [key, setKeyState] = useState('');
	const [keyStored, setKeyStored] = useState(false);
	const [busy, setBusy] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [result, setResult] = useState<SystemBackupRecoveryKeyCheck>();

	useEffect(() => {
		if (!client) return;
		const scope = backupRequestScope(() => alive.current);
		client.systemBackups
			.policies()
			.then((collection) => {
				scope.check();
				setKeyStored(collection.recoveryKeyStored);
			})
			.catch(() => {});
	}, [alive, client, clientGeneration]);

	const setKey = (value: string) => {
		setKeyState(value);
		setResult(undefined);
	};

	const verify = async () => {
		const scope = backupRequestScope(() => alive.current);
		if (!client || !canVerify) return;
		setBusy(true);
		setErrorMessage(undefined);
		setResult(undefined);
		const outcome = await verifyKey(client, key.trim(), scope);
		if (alive.current) setBusy(false);
		if (outcome.kind === 'checked') setResult(outcome.check);
		else if (outcome.kind === 'error') setErrorMessage(outcome.message);
	};

	const keyMissing = !keyStored && key.trim() === '';

	return {
		key,
		setKey,
		keyStored,
		busy,
		errorMessage,
		result,
		summary: result ? recoveryKeyCheckSummary(result) : undefined,
		footer: keyStored
			? 'Leave empty to check the configured recovery key. Nothing is changed.'
			: 'Enter the recovery key to check. Nothing is changed.',
		canVerify,
		verifyDisabled: busy || keyMissing || !canVerify,
		verify: () => void verify()
	};
}

export type RecoveryKeyVerifyModel = ReturnType<typeof useRecoveryKeyVerify>;
