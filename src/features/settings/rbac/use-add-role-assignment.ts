import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import type { Role } from '@/sdk/models/role/Role';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import {
	collectAllProjects,
	formatValidationFields,
	useSupportsGroups,
	validationFields,
	type AssignmentScope
} from './rbac-models';
import { withAddedAssignment, type ResourceScopeChoice, type ScopedAssignment } from './rbac-scope';
import { writeAssignments, type AssignmentSubject } from './use-user-role-assignments';

export type AddRoleAssignmentPayload = {
	subject: AssignmentSubject;
	availableRoles: Role[];
	availableEnvironments: Environment[];
	existingAssignments: ScopedAssignment[];
	onSaved: () => Promise<void>;
};

type ProjectOptions = { environmentId: string; projects: ProjectDetails[]; failed: boolean };

export function useAddRoleAssignment() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<AddRoleAssignmentPayload>(token);
	const supportsResourceScopes = useSupportsGroups();

	const [selectedRoleId, setSelectedRoleId] = useState('');
	const [scope, setScope] = useState<AssignmentScope>('global');
	const [selectedEnvironmentId, setSelectedEnvironmentId] = useState('');
	const [resourceType, setResourceType] = useState<ResourceScopeChoice>('');
	const [resourceId, setResourceId] = useState('');
	const [projectOptions, setProjectOptions] = useState<ProjectOptions>();
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();

	const showsResourceScope =
		supportsResourceScopes && scope === 'environment' && selectedEnvironmentId !== '';
	const effectiveResourceType = showsResourceScope ? resourceType : '';
	const needsProjects = effectiveResourceType === 'project';

	useEffect(() => {
		if (!needsProjects) return;
		const client = useClientManager.getState().client;
		if (!client) return;
		let cancelled = false;
		const environmentId = selectedEnvironmentId;
		collectAllProjects(client, environmentId)
			.then((projects) => {
				if (!cancelled) setProjectOptions({ environmentId, projects, failed: false });
			})
			.catch(() => {
				if (!cancelled) setProjectOptions({ environmentId, projects: [], failed: true });
			});
		return () => {
			cancelled = true;
		};
	}, [needsProjects, selectedEnvironmentId]);

	const currentProjects =
		projectOptions?.environmentId === selectedEnvironmentId ? projectOptions : undefined;

	const chooseEnvironment = (id: string) => {
		setSelectedEnvironmentId(id);
		setResourceId('');
	};

	const chooseResourceType = (value: ResourceScopeChoice) => {
		setResourceType(value);
		setResourceId('');
	};

	const trimmedResourceId = resourceId.trim();
	const canSave =
		selectedRoleId !== '' &&
		(scope === 'global' || selectedEnvironmentId !== '') &&
		(effectiveResourceType === '' || trimmedResourceId !== '') &&
		!isSaving;

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || !payload) return;
		setIsSaving(true);
		setFormError(undefined);
		const environmentId = scope === 'global' ? undefined : selectedEnvironmentId;
		const inputs = withAddedAssignment(payload.existingAssignments, {
			roleId: selectedRoleId,
			environmentId,
			resourceType: effectiveResourceType === '' ? undefined : effectiveResourceType,
			resourceId: effectiveResourceType === '' ? undefined : trimmedResourceId
		});
		await withCleanup(
			async () => {
				try {
					await writeAssignments(client, payload.subject, inputs);
					showToast(Toasts.success('Role assigned'));
					await payload.onSaved();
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
		availableRoles: payload?.availableRoles ?? [],
		availableEnvironments: payload?.availableEnvironments ?? [],
		selectedRoleId,
		setSelectedRoleId,
		scope,
		setScope,
		selectedEnvironmentId,
		setSelectedEnvironmentId: chooseEnvironment,
		showsResourceScope,
		resourceType: effectiveResourceType,
		setResourceType: chooseResourceType,
		resourceId,
		setResourceId,
		projects: currentProjects?.projects ?? [],
		isLoadingProjects: needsProjects && currentProjects === undefined,
		usesProjectPicker: needsProjects && (currentProjects?.projects.length ?? 0) > 0,
		formError,
		canSave,
		save: () => void save(),
		cancel: nav.back
	};
}

export type AddRoleAssignmentModel = ReturnType<typeof useAddRoleAssignment>;
