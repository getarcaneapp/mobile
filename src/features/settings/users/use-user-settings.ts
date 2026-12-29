import { useCallback, useEffect, useRef, useState } from 'react';

import { parseWholeNumber } from '@/core/text';
import { friendlyErrorMessage } from '@/core/errors';
import { keepEdits } from '@/core/edited-values';
import { withCleanup } from '@/core/with-cleanup';
import { EnvironmentID } from '@/sdk/client/environment';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { PublicSetting } from '@/sdk/models/settings/Settings';
import { useClientManager } from '@/stores/client-manager';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

type UserSettingsForm = { enableGravatar: boolean; avatarMaxUploadSizeMb: string };

const initialForm: UserSettingsForm = { enableGravatar: false, avatarMaxUploadSizeMb: '2' };

function isEnabledValue(value: string | undefined): boolean {
	return value?.toLowerCase() === 'true';
}

async function fetchSettingValues(client: ArcaneClient): Promise<Map<string, string>> {
	const settings = await client.settings.getSettings({ envID: EnvironmentID.localDocker });
	const values = new Map(settings.map((setting) => [setting.key, setting.value]));
	if ((await client.apiGeneration()) !== 'v3') return values;
	const manager = await client.settings
		.getGlobalSettings({ scope: 'manager' })
		.catch((): PublicSetting[] => []);
	for (const setting of manager) values.set(setting.key, setting.value);
	return values;
}

async function fetchUserSettings(client: ArcaneClient) {
	const settings = await fetchSettingValues(client);
	const uploadLimit = settings.get('avatarMaxUploadSizeMb');
	const loaded: UserSettingsForm = {
		enableGravatar: isEnabledValue(settings.get('enableGravatar')),
		avatarMaxUploadSizeMb: uploadLimit ?? initialForm.avatarMaxUploadSizeMb
	};
	return { loaded, supportsUploadLimit: uploadLimit !== undefined };
}

async function writeUserSettings(
	client: ArcaneClient,
	changes: Record<string, string>
): Promise<void> {
	const { avatarMaxUploadSizeMb, ...environment } = changes;
	const usesGlobal = avatarMaxUploadSizeMb !== undefined && (await client.apiGeneration()) === 'v3';
	const local = usesGlobal ? environment : changes;
	if (Object.keys(local).length > 0) {
		const path = client.rest.environmentPath(EnvironmentID.localDocker, 'settings');
		await client.rest.put<PublicSetting[]>(path, { body: local });
	}
	if (usesGlobal) {
		await client.settings.updateGlobalSettings({
			scope: 'manager',
			body: { avatarMaxUploadSizeMb }
		});
	}
}

export function useUserSettings() {
	const [{ values, original }, setForm] = useState({ values: initialForm, original: initialForm });
	const { enableGravatar, avatarMaxUploadSizeMb } = values;
	const [supportsAvatarUploadLimit, setSupportsAvatarUploadLimit] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();

	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[]
	);

	const hasChanges =
		enableGravatar !== original.enableGravatar ||
		(supportsAvatarUploadLimit && avatarMaxUploadSizeMb !== original.avatarMaxUploadSizeMb);
	useUnsavedChanges(hasChanges);

	const update = (patch: Partial<UserSettingsForm>) =>
		setForm((form) => ({ ...form, values: { ...form.values, ...patch } }));

	const loadSettings = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					const { loaded, supportsUploadLimit } = await fetchUserSettings(client);
					if (!mounted.current) return;
					setForm((form) => ({
						values: keepEdits(form.values, form.original, loaded),
						original: loaded
					}));
					setSupportsAvatarUploadLimit(supportsUploadLimit);
				} catch (error) {
					if (!mounted.current) return;
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => {
				if (mounted.current) setIsLoading(false);
			}
		);
	}, []);

	useEffect(() => {
		void loadSettings();
	}, [loadSettings]);

	const revertChanges = () => {
		setForm({ values: original, original });
		setErrorMessage(undefined);
	};

	const saveSettings = async () => {
		const manager = useClientManager.getState();
		const client = manager.client;
		if (!client) return;

		let limit = avatarMaxUploadSizeMb;
		if (supportsAvatarUploadLimit) {
			const trimmed = avatarMaxUploadSizeMb.trim();
			const uploadLimit = parseWholeNumber(trimmed) ?? Number.NaN;
			if (!Number.isInteger(uploadLimit) || uploadLimit < 1 || uploadLimit > 50) {
				setErrorMessage('Maximum Upload Size must be between 1 and 50 MB.');
				return;
			}
			limit = String(uploadLimit);
			update({ avatarMaxUploadSizeMb: limit });
		}

		const changedSettings: Record<string, string> = {};
		if (enableGravatar !== original.enableGravatar)
			changedSettings.enableGravatar = String(enableGravatar);
		if (supportsAvatarUploadLimit && limit !== original.avatarMaxUploadSizeMb)
			changedSettings.avatarMaxUploadSizeMb = limit;
		if (Object.keys(changedSettings).length === 0) return;

		setIsSaving(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					await writeUserSettings(client, changedSettings);
					if (!mounted.current) return;

					const gravatarChanged = changedSettings.enableGravatar !== undefined;
					setForm((form) => ({
						...form,
						original: { enableGravatar, avatarMaxUploadSizeMb: limit }
					}));
					showToast(Toasts.success('User settings saved'));

					if (gravatarChanged) await manager.refreshCurrentUserAvatar(true);
				} catch (error) {
					if (!mounted.current) return;
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => {
				if (mounted.current) setIsSaving(false);
			}
		);
	};

	return {
		enableGravatar,
		setEnableGravatar: (enabled: boolean) => update({ enableGravatar: enabled }),
		avatarMaxUploadSizeMb,
		setAvatarMaxUploadSizeMb: (limit: string) => update({ avatarMaxUploadSizeMb: limit }),
		supportsAvatarUploadLimit,
		isLoading,
		isSaving,
		errorMessage,
		hasChanges,
		load: loadSettings,
		revertChanges,
		save: () => void saveSettings()
	};
}
