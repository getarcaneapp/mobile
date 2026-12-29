import { useCallback, useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { useIsGlobalAdmin } from '../rbac/rbac-models';

import { ldapConfiguration, type LdapConfiguration } from './ldap-settings-model';

async function fetchLdapConfiguration(client: ArcaneClient): Promise<LdapConfiguration> {
	const settings = await client.settings.getGlobalSettings({ scope: 'authentication' });
	return ldapConfiguration(Object.fromEntries(settings.map(({ key, value }) => [key, value])));
}

export function useLdapSettings() {
	const client = useClientManager((s) => s.client);
	const apiGeneration = useClientManager((s) => s.apiGeneration);
	const isV3 = apiGeneration === 'v3';
	const isGlobalAdmin = useIsGlobalAdmin();

	const [configuration, setConfiguration] = useState<LdapConfiguration>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [isSyncing, setIsSyncing] = useState(false);

	const load = useCallback(async () => {
		if (!client || !isV3) return;
		setConfiguration(undefined);
		setErrorMessage(undefined);
		try {
			setConfiguration(await fetchLdapConfiguration(client));
		} catch (error) {
			setErrorMessage(friendlyErrorMessage(error));
		}
	}, [client, isV3]);

	useEffect(() => {
		void load();
	}, [load]);

	const syncNow = useCallback(async () => {
		if (!client) return;
		setIsSyncing(true);
		await withCleanup(
			async () => {
				try {
					await client.users.syncLdap();
					showToast(Toasts.success('LDAP sync finished'));
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
			},
			() => setIsSyncing(false)
		);
	}, [client]);

	return {
		configuration,
		isUnsupported: apiGeneration === 'legacy' || configuration?.supported === false,
		errorMessage,
		canSync: isGlobalAdmin && configuration?.enabled === true,
		isSyncing,
		reload: () => void load(),
		syncNow: () => void syncNow()
	};
}
