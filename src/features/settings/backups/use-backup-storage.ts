import { useCallback, useEffect, useRef, useState } from 'react';

import { useAppIsActive } from '@/core/app-state';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useIsScreenFocused } from '@/features/containers/hooks';
import { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { BackupStorageStats } from '@/sdk/models/backup/BackupStorageStats';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { showToast, Toasts } from '@/ui/toast';

import { backupStorageSummary, type BackupStorageSummary } from './backup-storage';
import { backupRequestScope, useAliveRef } from './backup-scope';

export function storageEnvironmentKey(environments: Environment[]): string {
	const ids = environments.filter((environment) => environment.enabled).map((e) => e.id);
	if (!ids.includes(EnvironmentID.localDocker)) ids.unshift(EnvironmentID.localDocker);
	return ids.join(',');
}

type StorageState =
	| { kind: 'idle' }
	| { kind: 'unsupported' }
	| { kind: 'error'; message: string }
	| { kind: 'loaded'; stats: BackupStorageStats };

const pollInterval = 60_000;

type StorageOutcome =
	| { kind: 'stale' }
	| { kind: 'unsupported' }
	| { kind: 'error'; message: string }
	| { kind: 'loaded'; stats: BackupStorageStats };

async function fetchStorage(
	request: () => Promise<BackupStorageStats>,
	scope: { check(): void }
): Promise<StorageOutcome> {
	try {
		const stats = await request();
		scope.check();
		return { kind: 'loaded', stats };
	} catch (error) {
		if (isCancellation(error)) return { kind: 'stale' };
		if (isArcaneError(error, 'notFound')) return { kind: 'unsupported' };
		return { kind: 'error', message: friendlyErrorMessage(error) };
	}
}

export function useBackupStorage(enabled: boolean) {
	const client = useClientManager((s) => s.client);
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const environmentKey = useEnvironmentsStore((s) => storageEnvironmentKey(s.environments));
	const isFocused = useIsScreenFocused();
	const isActive = useAppIsActive();
	const alive = useAliveRef();
	const requestID = useRef(0);
	const [loaded, setLoaded] = useState<{ generation: number; state: StorageState }>();
	const state: StorageState =
		loaded?.generation === clientGeneration ? loaded.state : { kind: 'idle' };
	const [refreshing, setRefreshing] = useState(false);
	const active = enabled && isV3;

	const apply = useCallback(
		async (request: () => Promise<BackupStorageStats>, reportErrors: boolean) => {
			const id = ++requestID.current;
			const scope = backupRequestScope(() => alive.current);
			const outcome = await fetchStorage(request, scope);
			if (outcome.kind === 'stale' || requestID.current !== id) return;
			if (outcome.kind === 'error') {
				const message = outcome.message;
				if (reportErrors) showToast(Toasts.error(message));
				setLoaded((current) =>
					current?.generation === clientGeneration && current.state.kind === 'loaded'
						? current
						: { generation: clientGeneration, state: { kind: 'error', message } }
				);
				return;
			}
			setLoaded({ generation: clientGeneration, state: outcome });
		},
		[alive, clientGeneration]
	);

	const load = useCallback(async () => {
		if (!active || !client) return;
		const envIDs = environmentKey.split(',');
		await apply(() => client.systemBackups.storageStats({ envIDs }), false);
	}, [active, apply, client, environmentKey]);

	useEffect(() => {
		void load();
	}, [load]);

	useEffect(() => {
		if (!active || !isFocused || !isActive) return;
		const timer = setInterval(() => void load(), pollInterval);
		return () => clearInterval(timer);
	}, [active, isFocused, isActive, load]);

	const refresh = async () => {
		if (!active || !client || refreshing) return;
		const envIDs = environmentKey.split(',');
		setRefreshing(true);
		await withCleanup(
			() => apply(() => client.systemBackups.refreshStorageStats({ envIDs }), true),
			() => {
				if (alive.current) setRefreshing(false);
			}
		);
	};

	const summary: BackupStorageSummary | undefined =
		state.kind === 'loaded' ? backupStorageSummary(state.stats) : undefined;

	return {
		visible: active && state.kind !== 'unsupported' && state.kind !== 'idle',
		summary,
		errorMessage: state.kind === 'error' ? state.message : undefined,
		refreshing,
		load,
		refresh: () => void refresh()
	};
}

export type BackupStorageModel = ReturnType<typeof useBackupStorage>;
