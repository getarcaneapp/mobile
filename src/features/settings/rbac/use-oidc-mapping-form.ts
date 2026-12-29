import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { OidcRoleMapping } from '@/sdk/models/role/OidcRoleMapping';
import type { Role } from '@/sdk/models/role/Role';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import { formatValidationFields, validationFields, type AssignmentScope } from './rbac-models';

export type OIDCMappingFormPayload = {
	editing: OidcRoleMapping | undefined;
	availableRoles: Role[];
	availableEnvironments: Environment[];
	onSaved: () => Promise<void>;
};

const scopeOf = (mapping: OidcRoleMapping | undefined): AssignmentScope =>
	mapping?.environmentId === undefined ? 'global' : 'environment';

export function useOIDCMappingForm() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<OIDCMappingFormPayload>(token);
	const editing = payload?.editing;

	const [claimValue, setClaimValue] = useState(editing?.claimValue ?? '');
	const [roleId, setRoleId] = useState(editing?.roleId ?? '');
	const [scope, setScope] = useState<AssignmentScope>(scopeOf(editing));
	const [environmentId, setEnvironmentId] = useState(editing?.environmentId ?? '');
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();

	const canSave =
		claimValue !== '' && roleId !== '' && (scope === 'global' || environmentId !== '') && !isSaving;

	const persistedEnvironmentId = scope === 'global' ? '' : environmentId;
	const hasChanges = editing
		? claimValue !== editing.claimValue ||
			roleId !== editing.roleId ||
			scope !== scopeOf(editing) ||
			persistedEnvironmentId !== (editing.environmentId ?? '')
		: claimValue !== '' || roleId !== '' || scope !== 'global' || persistedEnvironmentId !== '';

	const revertChanges = () => {
		setClaimValue(editing?.claimValue ?? '');
		setRoleId(editing?.roleId ?? '');
		setScope(scopeOf(editing));
		setEnvironmentId(editing?.environmentId ?? '');
		setFormError(undefined);
	};

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsSaving(true);
		setFormError(undefined);
		const body = {
			claimValue,
			roleId,
			environmentId: scope === 'global' ? undefined : environmentId
		};
		const successMessage = editing ? 'Role mapping updated' : 'Role mapping created';
		await withCleanup(
			async () => {
				try {
					if (editing) {
						await client.oidcRoleMappings.update({ id: editing.id, body });
					} else {
						await client.oidcRoleMappings.create({ body });
					}
					showToast(Toasts.success(successMessage));
					if (payload) await payload.onSaved();
					nav.back();
				} catch (error) {
					const fields = validationFields(error);
					setFormError(fields ? formatValidationFields(fields) : friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	return {
		title: editing ? 'Edit Mapping' : 'New Mapping',
		availableRoles: payload?.availableRoles ?? [],
		availableEnvironments: payload?.availableEnvironments ?? [],
		claimValue,
		setClaimValue,
		roleId,
		setRoleId,
		scope,
		setScope,
		environmentId,
		setEnvironmentId,
		isSaving,
		formError,
		canSave,
		hasChanges,
		revertChanges,
		save: () => void save(),
		cancel: nav.back
	};
}

export type OIDCMappingFormModel = ReturnType<typeof useOIDCMappingForm>;
