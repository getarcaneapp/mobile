import { useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useSettingsNavigation } from '@/features/settings/shared/settings-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { GitCredential } from '@/sdk/models/gitOps/GitCredential';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useChangedSinceOpen, useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { useRoutePayload } from '../dynamic-resources/dynamic-resource-routes';
import {
	gitCredentialCreateBody,
	gitCredentialForm,
	gitCredentialFormValid,
	gitCredentialUpdateBody,
	type GitCredentialForm
} from './git-credentials-logic';
import type { GitCredentialFormPayload } from './use-git-credentials';

async function saveCredential(
	client: ArcaneClient,
	form: GitCredentialForm,
	credential: GitCredential | undefined
): Promise<string | undefined> {
	try {
		if (credential)
			await client.gitCredentials.update({
				id: credential.id,
				body: gitCredentialUpdateBody(form, credential)
			});
		else await client.gitCredentials.create({ body: gitCredentialCreateBody(form) });
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

export function useGitCredentialForm() {
	const nav = useSettingsNavigation();
	const payload = useRoutePayload<GitCredentialFormPayload>();
	const credential = payload?.credential;
	const [form, setForm] = useState(() => gitCredentialForm(credential));
	const leave = useUnsavedChanges(useChangedSinceOpen(form));
	const [saving, setSaving] = useState(false);
	const [formError, setFormError] = useFormError();

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || saving || !gitCredentialFormValid(form, credential)) return;
		setSaving(true);
		setFormError(undefined);
		await withCleanup(
			async () => {
				const failure = await saveCredential(client, form, credential);
				if (failure !== undefined) {
					setFormError(failure);
					return;
				}
				showToast(Toasts.success(credential ? 'Credential saved' : 'Credential created'));
				payload?.onSaved();
				leave();
			},
			() => setSaving(false)
		);
	};

	return {
		title: credential ? 'Edit Credential' : 'Add Credential',
		isEditing: credential !== undefined,
		form,
		update: (patch: Partial<GitCredentialForm>) => setForm((current) => ({ ...current, ...patch })),
		secretPlaceholder: credential ? 'Leave blank to keep current value' : 'Required',
		optionalPlaceholder: credential ? 'Leave blank to keep current value' : 'Optional',
		saving,
		formError,
		saveDisabled: saving || !gitCredentialFormValid(form, credential),
		save: () => void save(),
		cancel: nav.back
	};
}

export type GitCredentialFormModel = ReturnType<typeof useGitCredentialForm>;
