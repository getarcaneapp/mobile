import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import { formatValidationFields, validationFields } from './rbac-models';

export type GroupClaimMappingPayload = { groupId: string; onSaved: () => Promise<void> };

export function useGroupClaimMapping() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const [payload] = useState(() => settingsPayloads.get<GroupClaimMappingPayload>(token));

	const [claimValue, setClaimValue] = useState('');
	const [isSaving, setIsSaving] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();

	const trimmed = claimValue.trim();
	const canSave = trimmed !== '' && payload !== undefined && !isSaving;

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || !payload || trimmed === '') return;
		setIsSaving(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					await client.groups.createIdpMapping({
						body: { claimValue: trimmed, groupId: payload.groupId }
					});
					showToast(Toasts.success('Claim mapping added'));
					await payload.onSaved();
					nav.back();
				} catch (error) {
					const fields = validationFields(error);
					setErrorMessage(fields ? formatValidationFields(fields) : friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	return {
		claimValue,
		setClaimValue,
		errorMessage,
		canSave,
		save: () => void save(),
		cancel: nav.back
	};
}

export type GroupClaimMappingModel = ReturnType<typeof useGroupClaimMapping>;
