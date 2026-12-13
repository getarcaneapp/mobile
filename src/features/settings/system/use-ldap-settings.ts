import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { PublicSetting } from '@/sdk/models/settings/Settings';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { useIsGlobalAdmin } from '../rbac/rbac-models';

import {
	initialLdapForm,
	ldapSettingsBody,
	ldapStateFromSettings,
	ldapValidationError,
	sameLdapForm,
	storedBindPasswordAfterSave,
	type LdapForm,
	type LdapSettingsState
} from './ldap-settings-model';

type LoadedLdapSettings = LdapSettingsState & { locked: boolean };

async function fetchLdapSettings(client: ArcaneClient): Promise<LoadedLdapSettings> {
	const dtos = await client.settings.getGlobalSettings({ scope: 'authentication' });
	const dict: Record<string, string> = {};
	for (const dto of dtos) dict[dto.key] = dto.value;
	return {
		...ldapStateFromSettings(dict),
		locked: PublicSetting.isLocked(dtos.find((dto) => dto.key === 'ldapEnabled'))
	};
}

export function useLdapSettings() {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canSync = useIsGlobalAdmin();

	const [form, setForm] = useState<LdapForm>(initialLdapForm);
	const [loaded, setLoaded] = useState<LoadedLdapSettings>();
	const [isLoading, setIsLoading] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [isSyncing, setIsSyncing] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();

	const latestForm = useRef(form);
	useLayoutEffect(() => {
		latestForm.current = form;
	});

	const update = useCallback(<Key extends keyof LdapForm>(key: Key, value: LdapForm[Key]) => {
		setForm((current) => ({ ...current, [key]: value }));
	}, []);

	const load = useCallback(async () => {
		if (!client || !isV3) return;
		setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					const next = await fetchLdapSettings(client);
					setForm(next.form);
					setLoaded(next);
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	}, [client, isV3]);

	useEffect(() => {
		void load();
	}, [load]);

	const hasChanges = !isLoading && loaded !== undefined && !sameLdapForm(form, loaded.form);

	const revertChanges = useCallback(() => {
		if (!loaded) return;
		setForm(loaded.form);
		setErrorMessage(undefined);
	}, [loaded]);

	const save = useCallback(async () => {
		if (!client || !loaded) return;
		const current = latestForm.current;
		const validationError = ldapValidationError(current, loaded);
		if (validationError) {
			setErrorMessage(validationError);
			showToast(Toasts.error(validationError));
			return;
		}
		setIsSaving(true);
		setErrorMessage(undefined);
		const body = ldapSettingsBody(current);
		const hasStoredBindPassword = storedBindPasswordAfterSave(
			current,
			loaded.hasStoredBindPassword
		);
		const saved: LdapForm = { ...current, ldapBindPassword: '', ldapClearBindPassword: false };
		await withCleanup(
			async () => {
				try {
					await client.settings.updateGlobalSettings({ scope: 'authentication', body });
					setForm(saved);
					setLoaded({ ...loaded, form: saved, hasStoredBindPassword });
					void useClientManager.getState().refreshLoginCapabilities();
					showToast(Toasts.success('LDAP settings saved'));
				} catch (error) {
					const message = friendlyErrorMessage(error);
					setErrorMessage(message);
					showToast(Toasts.error(message));
				}
			},
			() => setIsSaving(false)
		);
	}, [client, loaded]);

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
		form,
		update,
		isSupported: isV3 && loaded?.supported === true,
		isLoaded: loaded !== undefined,
		isLocked: loaded?.locked === true,
		hasStoredBindPassword: loaded?.hasStoredBindPassword === true,
		canSync: canSync && loaded?.form.ldapEnabled === true && !hasChanges,
		isLoading,
		isSaving,
		isSyncing,
		errorMessage,
		hasChanges,
		save: () => void save(),
		revertChanges,
		syncNow: () => void syncNow()
	};
}

export type LdapSettingsModel = ReturnType<typeof useLdapSettings>;
