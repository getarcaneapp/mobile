import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useClientManager } from '@/stores/client-manager';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import { formatValidationFields, validationFields } from './rbac-models';

export type NewGroupPayload = { onCreated: () => Promise<void> };

export function useNewGroup() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<NewGroupPayload>(token);

	const [name, setName] = useState('');
	const [description, setDescription] = useState('');
	const [isSaving, setIsSaving] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();

	const leave = useUnsavedChanges(name !== '' || description !== '');
	const trimmedName = name.trim();
	const canSave = trimmedName !== '' && !isSaving;

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || trimmedName === '') return;
		setIsSaving(true);
		setErrorMessage(undefined);
		const trimmedDescription = description.trim();
		const body = {
			name: trimmedName,
			description: trimmedDescription === '' ? undefined : trimmedDescription
		};
		await withCleanup(
			async () => {
				try {
					await client.groups.create({ body });
					showToast(Toasts.success('Group created'));
					if (payload) await payload.onCreated();
					leave();
				} catch (error) {
					const fields = validationFields(error);
					setErrorMessage(fields ? formatValidationFields(fields) : friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	return {
		name,
		setName,
		description,
		setDescription,
		errorMessage,
		canSave,
		isSaving,
		save: () => void save(),
		cancel: nav.back
	};
}

export type NewGroupModel = ReturnType<typeof useNewGroup>;
