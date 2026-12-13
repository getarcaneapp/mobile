import { randomUUID } from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import { useCallback, useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { PaginationLoader } from '@/core/networking/pagination-loader';
import { useIsScreenFocused } from '@/features/containers/hooks';
import {
	settingsPayloads,
	useSettingsNavigation
} from '@/features/settings/shared/settings-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import { ArcaneRequestOptions } from '@/sdk/http/requestOptions';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type {
	SecretProvider,
	SecretProviderMutationResponse
} from '@/sdk/models/variable/SecretProvider';
import type { EnvironmentSyncStatus } from '@/sdk/models/variable/Variable';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts, type Toast } from '@/ui/toast';

export const SecretProviderRoutes = {
	list: 'settings/customize/secret-providers',
	editor: 'settings/customize/secret-provider-editor'
} as const;

export interface SecretProviderEditorPayload {
	provider?: SecretProvider;
	environments: Environment[];
	onSaved: (response: SecretProviderMutationResponse) => void;
}

export function useSecretProviderPermissions() {
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canList = usePermission('variables:providers:list', null);
	const canCreate = usePermission('variables:providers:create', null);
	const canUpdate = usePermission('variables:providers:update', null);
	const canDelete = usePermission('variables:providers:delete', null);
	const canRefresh = usePermission('variables:providers:refresh', null);
	return {
		isV3,
		canList: isV3 && canList,
		canCreate: isV3 && canCreate,
		canUpdate: isV3 && canUpdate,
		canDelete: isV3 && canDelete,
		canRefresh: isV3 && canRefresh
	};
}

export function providerBatchOptions(): ArcaneRequestOptions {
	return ArcaneRequestOptions.withActivityBatchID(randomUUID().toLowerCase());
}

export function failedSyncMessage(statuses: EnvironmentSyncStatus[]): string | undefined {
	const failed = statuses.filter((status) => status.status === 'error');
	if (failed.length === 0) return undefined;
	const names = failed.map((status) => status.environmentName || status.environmentID).join(', ');
	return `Sync failed on ${names}`;
}

const byName = (lhs: SecretProvider, rhs: SecretProvider) =>
	lhs.name.localeCompare(rhs.name, undefined, { sensitivity: 'base' });

async function loadEnvironments(client: ArcaneClient): Promise<Environment[]> {
	try {
		return await PaginationLoader.collect(async (start, limit) => {
			const response = await client.environments.list({
				query: { start, limit, sortBy: 'name', sortOrder: 'asc' }
			});
			return { items: response.data, pagination: response.pagination };
		});
	} catch {
		return [];
	}
}

type FetchOutcome =
	| { kind: 'loaded'; providers: SecretProvider[]; environments: Environment[] }
	| { kind: 'unsupported' }
	| { kind: 'error'; message: string };

async function fetchProviders(client: ArcaneClient): Promise<FetchOutcome> {
	try {
		const [providers, environments] = await Promise.all([
			client.variables.providers(),
			loadEnvironments(client)
		]);
		return { kind: 'loaded', providers: [...providers].sort(byName), environments };
	} catch (error) {
		if (isArcaneError(error, 'notFound')) return { kind: 'unsupported' };
		return { kind: 'error', message: friendlyErrorMessage(error) };
	}
}

async function refreshProvider(client: ArcaneClient, provider: SecretProvider): Promise<Toast> {
	try {
		const response = await client.variables.refreshProvider({
			id: provider.id,
			options: providerBatchOptions()
		});
		const failure = failedSyncMessage(response.syncResults) ?? response.provider?.lastError;
		return failure ? Toasts.error(failure) : Toasts.success(`${provider.name} refreshed`);
	} catch (error) {
		return Toasts.error(friendlyErrorMessage(error));
	}
}

async function deleteProvider(
	client: ArcaneClient,
	provider: SecretProvider
): Promise<{ deleted: boolean; toast: Toast }> {
	try {
		const response = await client.variables.deleteProvider({
			id: provider.id,
			options: providerBatchOptions()
		});
		const failure = failedSyncMessage(response.syncResults);
		return {
			deleted: true,
			toast: failure ? Toasts.error(failure) : Toasts.success('Provider deleted')
		};
	} catch (error) {
		return { deleted: false, toast: Toasts.error(friendlyErrorMessage(error)) };
	}
}

export function useProviderActions(onChanged: () => void) {
	const permissions = useSecretProviderPermissions();
	const nav = useSettingsNavigation();
	const [refreshingIDs, setRefreshingIDs] = useState<ReadonlySet<string>>(() => new Set());

	const setRefreshing = (id: string, isRefreshing: boolean) =>
		setRefreshingIDs((current) => {
			const next = new Set(current);
			if (isRefreshing) next.add(id);
			else next.delete(id);
			return next;
		});

	const refresh = async (provider: SecretProvider) => {
		const client = useClientManager.getState().client;
		if (!client || !permissions.canRefresh) return;
		setRefreshing(provider.id, true);
		const message = await refreshProvider(client, provider);
		setRefreshing(provider.id, false);
		showToast(message);
		onChanged();
	};

	const openEditor = (environments: Environment[], provider?: SecretProvider) => {
		const payload: SecretProviderEditorPayload = {
			provider,
			environments,
			onSaved: () => onChanged()
		};
		nav.push(SecretProviderRoutes.editor, { token: settingsPayloads.put(payload) });
	};

	const copyKey = (key: string) => {
		void Clipboard.setStringAsync(key);
		showToast(Toasts.copied('Key copied'));
	};

	return {
		...permissions,
		refreshingIDs,
		isRefreshing: (provider: SecretProvider) => refreshingIDs.has(provider.id),
		refresh: (provider: SecretProvider) => void refresh(provider),
		openEditor,
		openList: () => nav.push(SecretProviderRoutes.list),
		copyKey
	};
}

type ListState =
	| { kind: 'loading' }
	| { kind: 'unsupported' }
	| { kind: 'error'; message: string }
	| { kind: 'loaded' };

export function useSecretProviders() {
	const client = useClientManager((s) => s.client);
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const isFocused = useIsScreenFocused();
	const [providers, setProviders] = useState<SecretProvider[]>([]);
	const [environments, setEnvironments] = useState<Environment[]>([]);
	const [state, setState] = useState<ListState>({ kind: 'loading' });
	const [deleteTarget, setDeleteTarget] = useState<SecretProvider>();

	const load = useCallback(async () => {
		if (!client) return;
		const outcome = await fetchProviders(client);
		if (outcome.kind === 'loaded') {
			setProviders(outcome.providers);
			setEnvironments(outcome.environments);
			setState({ kind: 'loaded' });
		} else if (outcome.kind === 'unsupported') {
			setState({ kind: 'unsupported' });
		} else {
			setState((current) =>
				current.kind === 'loaded' ? current : { kind: 'error', message: outcome.message }
			);
		}
	}, [client]);

	useEffect(() => {
		if (isFocused) void load();
	}, [load, isFocused, clientGeneration]);

	const actions = useProviderActions(() => void load());

	const remove = async (provider: SecretProvider) => {
		setDeleteTarget(undefined);
		if (!client || !actions.canDelete) return;
		const outcome = await deleteProvider(client, provider);
		if (outcome.deleted)
			setProviders((current) => current.filter((entry) => entry.id !== provider.id));
		showToast(outcome.toast);
		void load();
	};

	return {
		...actions,
		providers,
		isLoading: state.kind === 'loading',
		isUnsupported: state.kind === 'unsupported',
		errorMessage: state.kind === 'error' ? state.message : undefined,
		load,
		deleteTarget,
		setDeleteTarget,
		remove: (provider: SecretProvider) => void remove(provider),
		openEditor: (provider?: SecretProvider) => actions.openEditor(environments, provider)
	};
}

export type SecretProvidersModel = ReturnType<typeof useSecretProviders>;
