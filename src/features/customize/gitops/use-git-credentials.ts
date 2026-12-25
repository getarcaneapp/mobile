import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import {
	settingsPayloads,
	useSettingsNavigation
} from '@/features/settings/shared/settings-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { GitCredential } from '@/sdk/models/gitOps/GitCredential';
import { useClientManager } from '@/stores/client-manager';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { gitCredentialLabel } from './git-credentials-logic';

export const GitCredentialRoutes = {
	list: 'settings/customize/git-credentials',
	form: 'settings/customize/git-credential-form'
} as const;

export interface GitCredentialFormPayload {
	credential?: GitCredential;
	onSaved: () => void;
}

type LoadResult =
	| { kind: 'loaded'; credentials: GitCredential[] }
	| { kind: 'unsupported' }
	| { kind: 'failed'; message: string };

async function fetchCredentials(client: ArcaneClient): Promise<LoadResult> {
	try {
		return { kind: 'loaded', credentials: await client.gitCredentials.list() };
	} catch (error) {
		if (isArcaneError(error, 'notFound')) return { kind: 'unsupported' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function deleteCredential(client: ArcaneClient, id: string): Promise<string | undefined> {
	try {
		await client.gitCredentials.delete({ id });
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

export function useGitCredentialsEnabled(): boolean {
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canRead = usePermission('git-repositories:read', null);
	return isV3 && canRead;
}

export function useGitCredentialList() {
	const enabled = useGitCredentialsEnabled();
	const client = useClientManager((s) => s.client);
	const [loaded, setLoaded] = useState<{ client: ArcaneClient; result: LoadResult }>();
	const result = enabled && loaded?.client === client ? loaded?.result : undefined;
	const [loading, setLoading] = useState(false);
	const requestID = useRef(0);

	const load = async () => {
		if (!enabled || !client) return;
		const request = ++requestID.current;
		setLoading(true);
		await withCleanup(
			async () => {
				const next = await fetchCredentials(client);
				if (requestID.current === request) setLoaded({ client, result: next });
			},
			() => {
				if (requestID.current === request) setLoading(false);
			}
		);
	};

	const loadRef = useRef(load);
	useEffect(() => {
		loadRef.current = load;
	});
	useFocusEffect(
		useCallback(() => {
			if (enabled && client) void loadRef.current();
		}, [enabled, client])
	);

	return {
		enabled,
		loading: loading || (enabled && result === undefined),
		credentials: result?.kind === 'loaded' ? result.credentials : undefined,
		unsupported: result?.kind === 'unsupported',
		errorMessage: result?.kind === 'failed' ? result.message : undefined,
		reload: () => loadRef.current()
	};
}

export function useGitCredentials() {
	const nav = useSettingsNavigation();
	const list = useGitCredentialList();
	const canCreate = usePermission('git-repositories:create', null);
	const canUpdate = usePermission('git-repositories:update', null);
	const canDelete = usePermission('git-repositories:delete', null);
	const [pendingDelete, setPendingDelete] = useState<GitCredential>();
	const reload = list.reload;

	useItemDeleteConfirmation(pendingDelete, setPendingDelete, (credential) => ({
		title: 'Delete Credential',
		message: `Delete ${gitCredentialLabel(credential)}?`,
		icon: 'trash',
		actions: [
			{
				title: 'Delete',
				role: 'destructive',
				action: () => {
					void (async () => {
						const client = useClientManager.getState().client;
						if (!client) return;
						const failure = await deleteCredential(client, credential.id);
						if (failure !== undefined) {
							showToast(Toasts.error(failure));
							return;
						}
						showToast(Toasts.success('Credential deleted'));
						await reload();
					})();
				}
			}
		]
	}));

	const openForm = (credential?: GitCredential) => {
		const payload: GitCredentialFormPayload = { credential, onSaved: () => void reload() };
		nav.push(GitCredentialRoutes.form, { token: settingsPayloads.put(payload) });
	};

	return {
		...list,
		credentials: list.credentials ?? [],
		canCreate: canCreate && !list.unsupported,
		canUpdate,
		canDelete: (credential: GitCredential) => canDelete && credential.repositoryCount === 0,
		showCreate: () => openForm(),
		openEdit: (credential: GitCredential) => {
			if (canUpdate) openForm(credential);
		},
		requestDelete: setPendingDelete
	};
}

export type GitCredentialsModel = ReturnType<typeof useGitCredentials>;
