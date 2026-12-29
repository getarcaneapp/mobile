import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { Group, GroupIdpMapping } from '@/sdk/models/group/Group';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { singleActionConfig, useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import { formatValidationFields, useIsGlobalAdmin, validationFields } from './rbac-models';
import type { GroupClaimMappingPayload } from './use-group-claim-mapping';
import type { GroupMembersPayload } from './use-group-members';

export type GroupDetailPayload = { group: Group };

export function useGroupDetail() {
	const nav = useSettingsNavigation();
	const params = useLocalSearchParams<{ id?: string; token?: string }>();
	const payload = settingsPayloads.usePayload<GroupDetailPayload>(params.token);
	const groupId = payload?.group.id ?? params.id;
	const canManage = useIsGlobalAdmin();

	const [group, setGroup] = useState<Group | undefined>(payload?.group);
	const [name, setName] = useState(payload?.group.name ?? '');
	const [description, setDescription] = useState(payload?.group.description ?? '');
	const [mappings, setMappings] = useState<GroupIdpMapping[]>([]);
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const [actionErrorMessage, setActionErrorMessage] = useState<string>();
	const [pendingDeleteMapping, setPendingDeleteMapping] = useState<GroupIdpMapping>();
	const fieldsInitialized = useRef(payload !== undefined);

	const applyGroup = useCallback((loaded: Group, resetFields: boolean) => {
		setGroup(loaded);
		if (resetFields) {
			setName(loaded.name);
			setDescription(loaded.description ?? '');
		}
	}, []);

	const load = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client || !groupId) return;
		const mappingsRequest = canManage
			? client.groups.idpMappings({ groupId }).catch(() => [] as GroupIdpMapping[])
			: Promise.resolve([] as GroupIdpMapping[]);
		try {
			const [loaded, loadedMappings] = await Promise.all([
				client.groups.get({ id: groupId }),
				mappingsRequest
			]);
			applyGroup(loaded, !fieldsInitialized.current);
			fieldsInitialized.current = true;
			setMappings(loadedMappings.filter((mapping) => mapping.groupId === groupId));
		} catch (error) {
			setFormError(friendlyErrorMessage(error));
		}
	}, [groupId, canManage, applyGroup, setFormError]);

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load])
	);

	const hasChanges =
		canManage &&
		group !== undefined &&
		(name.trim() !== group.name || description.trim() !== (group.description ?? ''));
	useUnsavedChanges(hasChanges);

	const revertChanges = () => {
		if (!group) return;
		setName(group.name);
		setDescription(group.description ?? '');
		setFormError(undefined);
	};

	const saveGroup = async () => {
		const client = useClientManager.getState().client;
		if (!client || !group) return;
		const trimmedName = name.trim();
		if (trimmedName === '') {
			setFormError('Name is required.');
			return;
		}
		setIsSaving(true);
		setFormError(undefined);
		await withCleanup(
			async () => {
				try {
					const updated = await client.groups.update({
						id: group.id,
						body: { name: trimmedName, description: description.trim() }
					});
					applyGroup(updated, true);
					showToast(Toasts.success('Group updated'));
				} catch (error) {
					const fields = validationFields(error);
					setFormError(fields ? formatValidationFields(fields) : friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	const deleteMapping = async (mapping: GroupIdpMapping) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		try {
			await client.groups.deleteIdpMapping({ id: mapping.id });
			setMappings((current) => current.filter((item) => item.id !== mapping.id));
			showToast(Toasts.success('Claim mapping removed'));
		} catch (error) {
			setActionErrorMessage(friendlyErrorMessage(error));
		}
	};

	useItemDeleteConfirmation(pendingDeleteMapping, setPendingDeleteMapping, (mapping) =>
		singleActionConfig({
			title: 'Remove Claim Mapping',
			message: `Stop syncing users with the “${mapping.claimValue}” claim into this group?`,
			icon: 'trash',
			confirmTitle: 'Remove',
			dismissOnConfirm: false,
			onConfirm: () => void deleteMapping(mapping)
		})
	);

	const openMembers = () => {
		if (!group) return;
		const handoff: GroupMembersPayload = { group };
		nav.push('settings/rbac/group-members', {
			groupId: group.id,
			token: settingsPayloads.put(handoff)
		});
	};

	const openRoleAssignments = () => {
		if (!group) return;
		nav.push('settings/rbac/user-role-assignments', { groupId: group.id });
	};

	const openAddMapping = () => {
		if (!group) return;
		const handoff: GroupClaimMappingPayload = { groupId: group.id, onSaved: load };
		nav.push('settings/rbac/group-claim-mapping', { token: settingsPayloads.put(handoff) });
	};

	return {
		group,
		title: group?.name ?? '',
		canManage,
		name,
		setName,
		description,
		setDescription,
		mappings,
		hasChanges,
		isSaving,
		formError,
		revertChanges,
		save: () => void saveGroup(),
		openMembers,
		openRoleAssignments,
		openAddMapping,
		requestDeleteMapping: setPendingDeleteMapping,
		actionErrorMessage,
		dismissActionError: () => setActionErrorMessage(undefined)
	};
}

export type GroupDetailModel = ReturnType<typeof useGroupDetail>;
