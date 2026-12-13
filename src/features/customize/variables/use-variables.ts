import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { useDebounced, useIsScreenFocused } from '@/features/containers/hooks';
import {
	settingsPayloads,
	useSettingsNavigation
} from '@/features/settings/shared/settings-routes';
import { ArcaneError } from '@/sdk/errors/ArcaneError';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { Permission } from '@/sdk/models/role/Permission';
import type { SecretProvider } from '@/sdk/models/variable/SecretProvider';
import type { GlobalVariable } from '@/sdk/models/variable/Variable';
import { useClientManager } from '@/stores/client-manager';
import { ListUX } from '@/ui/components/paginated-list.types';
import { showToast, Toasts } from '@/ui/toast';

import { filterSecretRows, secretRows, type SecretRow } from './secret-providers-logic';
import { useProviderActions } from './use-secret-providers';
import { syncSummary, useVariablesStore, type VariableSaveRequest } from './variables-store';

export type VariablesSegment = 'variables' | 'secrets';

export const VariablesRoutes = {
	editor: 'settings/customize/variable-editor',
	delete: 'settings/customize/variable-delete'
} as const;

export interface VariableEditorPayload {
	variable?: GlobalVariable;
	defaultSecret?: boolean;
	environments: Environment[];
	onSave: (request: VariableSaveRequest) => Promise<void>;
}

export interface DeleteVariablePayload {
	variable: GlobalVariable;
	onDelete: () => Promise<void>;
}

function useVariablePermissions() {
	const canRead = usePermission(Permission.Variables.read, null);
	const canCreate = usePermission(Permission.Variables.create, null);
	const canUpdate = usePermission(Permission.Variables.update, null);
	const canDelete = usePermission(Permission.Variables.delete, null);
	const canSync = usePermission(Permission.Variables.sync, null);
	return { canRead, canCreate, canUpdate, canDelete, canSync };
}

function requireClient() {
	const client = useClientManager.getState().client;
	if (!client) throw ArcaneError.transport('No Arcane client is available');
	return client;
}

export function useVariables() {
	const nav = useSettingsNavigation();
	const serverURL = useClientManager((s) => s.serverURL);
	const clientGeneration = useClientManager((s) => s.clientGeneration);
	const permissions = useVariablePermissions();
	const { canRead, canCreate, canUpdate, canDelete, canSync } = permissions;
	const [store, snapshot] = useVariablesStore();
	const [searchText, setSearchText] = useState('');
	const debouncedSearch = useDebounced(searchText, ListUX.searchDebounce);
	const [showsSyncStatus, setShowsSyncStatus] = useState(false);
	const [segment, setSegment] = useState<VariablesSegment>('variables');
	const isFocused = useIsScreenFocused();
	const providers = useProviderActions(() => {
		const client = useClientManager.getState().client;
		if (client) void store.loadProviders(client);
	});
	const canListProviders = providers.canList;

	const load = async () => {
		const client = useClientManager.getState().client;
		if (!canRead || !client) return;
		await store.load(client, { providers: canListProviders });
	};

	useEffect(() => {
		if (!canRead) return;
		store.reset();
		const client = useClientManager.getState().client;
		if (client) void store.load(client);
	}, [store, serverURL, canRead]);

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!canRead || !canListProviders || !isFocused || !client) return;
		void store.loadProviders(client);
	}, [store, serverURL, canRead, canListProviders, isFocused]);

	const pollingRevision = snapshot.pollingRevision;
	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!canRead || pollingRevision <= 0 || !client) return;
		let cancelled = false;
		void store.pollPendingSync(client, () => cancelled);
		return () => {
			cancelled = true;
		};
	}, [store, serverURL, clientGeneration, pollingRevision, canRead]);

	const showsSegments = snapshot.providersAvailable;
	const listedVariables = useMemo(
		() =>
			showsSegments
				? snapshot.variables.filter((variable) => !variable.isSecret)
				: snapshot.variables,
		[snapshot.variables, showsSegments]
	);

	const displayedVariables = useMemo(() => {
		const query = debouncedSearch.trim().toLowerCase();
		if (query === '') return listedVariables;
		return listedVariables.filter(
			(variable) =>
				variable.key.toLowerCase().includes(query) ||
				(!variable.isSecret && variable.value.toLowerCase().includes(query)) ||
				store.scopeLabel(variable).toLowerCase().includes(query)
		);
	}, [listedVariables, debouncedSearch, store]);

	const rowScopeLabel = (row: SecretRow) =>
		store.scopeLabel(row.kind === 'variable' ? row.variable : row.provider);

	const displayedSecrets = useMemo(
		() =>
			showsSegments
				? filterSecretRows(
						secretRows(snapshot.variables, snapshot.providers),
						debouncedSearch,
						(row) => store.scopeLabel(row.kind === 'variable' ? row.variable : row.provider)
					)
				: [],
		[showsSegments, snapshot.variables, snapshot.providers, debouncedSearch, store]
	);

	const syncVariables = async () => {
		const client = useClientManager.getState().client;
		if (!canSync || !client) return;
		void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
		try {
			await store.sync(client);
			showToast(Toasts.success('Variables synced'));
		} catch (error) {
			showToast(Toasts.error(friendlyErrorMessage(error)));
		}
	};

	const openEditor = (variable?: GlobalVariable) => {
		const payload: VariableEditorPayload = {
			variable,
			defaultSecret: variable === undefined && showsSegments && segment === 'secrets',
			environments: store.getSnapshot().environments,
			onSave: async (request) => {
				if (
					(request.kind === 'create' && !canCreate) ||
					(request.kind === 'update' && !canUpdate)
				) {
					throw ArcaneError.forbidden();
				}
				await store.save(request, requireClient());
			}
		};
		nav.push(VariablesRoutes.editor, { token: settingsPayloads.put(payload) });
	};

	const requestDelete = (variable: GlobalVariable) => {
		const payload: DeleteVariablePayload = {
			variable,
			onDelete: async () => {
				if (!canDelete) throw ArcaneError.forbidden();
				await store.delete(variable, requireClient());
			}
		};
		nav.push(VariablesRoutes.delete, { token: settingsPayloads.put(payload) });
	};

	const copyKey = (variable: GlobalVariable) => {
		void Clipboard.setStringAsync(variable.key);
		showToast(Toasts.copied('Key copied'));
	};

	const copyValue = (variable: GlobalVariable) => {
		void Clipboard.setStringAsync(variable.value);
		showToast(Toasts.copied('Value copied'));
	};

	return {
		...permissions,
		snapshot,
		displayedVariables,
		searchText,
		setSearchText,
		showsSyncStatus,
		setShowsSyncStatus,
		summary: syncSummary(snapshot.syncStatuses),
		scopeLabel: (variable: GlobalVariable) => store.scopeLabel(variable),
		rowScopeLabel,
		showsSegments,
		segment: showsSegments ? segment : 'variables',
		setSegment,
		displayedSecrets,
		providers,
		openProviders: providers.openList,
		openProviderEditor: (provider: SecretProvider) =>
			providers.openEditor(store.getSnapshot().environments, provider),
		showsToolbar: canRead && !snapshot.isUnsupported,
		load,
		syncVariables,
		openEditor,
		requestDelete,
		copyKey,
		copyValue
	};
}

export type VariablesModel = ReturnType<typeof useVariables>;
