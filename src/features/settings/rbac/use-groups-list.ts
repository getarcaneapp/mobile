import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { useDebounced, useOnChange } from '@/features/containers/hooks';
import type { Group } from '@/sdk/models/group/Group';
import { useClientManager } from '@/stores/client-manager';
import { singleActionConfig, useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { ListUX } from '@/ui/components/paginated-list.types';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';
import { useProgressiveList } from '../shared/use-progressive-list';

import { conflictMessage, useIsGlobalAdmin } from './rbac-models';
import type { GroupDetailPayload } from './use-group-detail';
import type { NewGroupPayload } from './use-new-group';

const pageSize = 50;

export function groupSummary(group: Group): string {
	const members = group.memberCount === 1 ? '1 member' : `${group.memberCount} members`;
	const roles = group.roleAssignmentCount === 1 ? '1 role' : `${group.roleAssignmentCount} roles`;
	return `${members} · ${roles}`;
}

export function useGroupsList() {
	const nav = useSettingsNavigation();
	const client = useClientManager((s) => s.client);
	const canManage = useIsGlobalAdmin();
	const [searchText, setSearchText] = useState('');
	const debouncedSearch = useDebounced(searchText, ListUX.searchDebounce);
	const [pendingDeleteGroup, setPendingDeleteGroup] = useState<Group>();
	const [actionErrorMessage, setActionErrorMessage] = useState<string>();

	const list = useProgressiveList<Group>({
		pageSize,
		search: debouncedSearch,
		fetchPage: client
			? (search, start, limit) => client.groups.listPaginated({ search, start, limit })
			: undefined
	});
	const { load } = list;

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load])
	);
	useOnChange(debouncedSearch, () => void load());

	const deleteGroup = async (group: Group) => {
		const current = useClientManager.getState().client;
		if (!current) return;
		try {
			await current.groups.delete({ id: group.id });
			list.removeItem(group.id);
			await load();
			showToast(Toasts.success('Group deleted'));
		} catch (error) {
			const conflict = conflictMessage(error);
			setActionErrorMessage(
				conflict
					? (conflict.message ??
							"This group can't be deleted because it would leave the system with no administrators.")
					: friendlyErrorMessage(error)
			);
		}
	};

	useItemDeleteConfirmation(pendingDeleteGroup, setPendingDeleteGroup, (group) =>
		singleActionConfig({
			title: 'Delete Group',
			message: `Delete the “${group.name}” group? Its members lose the roles it grants.`,
			icon: 'trash',
			confirmTitle: 'Delete',
			dismissOnConfirm: false,
			onConfirm: () => void deleteGroup(group)
		})
	);

	const openGroup = (group: Group) => {
		const payload: GroupDetailPayload = { group };
		nav.push('settings/rbac/group', { id: group.id, token: settingsPayloads.put(payload) });
	};

	const openCreate = () => {
		const payload: NewGroupPayload = { onCreated: load };
		nav.push('settings/rbac/new-group', { token: settingsPayloads.put(payload) });
	};

	return {
		...list,
		groups: list.items,
		canManage,
		searchText,
		setSearchText,
		openGroup,
		openCreate,
		requestDelete: setPendingDeleteGroup,
		actionErrorMessage,
		dismissActionError: () => setActionErrorMessage(undefined)
	};
}

export type GroupsListModel = ReturnType<typeof useGroupsList>;
