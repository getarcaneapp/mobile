import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useDebounced, useOnChange } from '@/features/containers/hooks';
import type { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { ListUX } from '@/ui/components/paginated-list.types';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';
import { useProgressiveList } from '../shared/use-progressive-list';

import { conflictMessage } from './rbac-models';
import { mergedMemberIDs, toggledSelection } from './rbac-scope';

export type AddGroupMembersPayload = {
	groupId: string;
	manualMemberIDs: string[];
	memberIDs: string[];
	onSaved: () => Promise<void>;
};

const pageSize = 50;
const emptyIDs: string[] = [];

export function useAddGroupMembers() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<AddGroupMembersPayload>(token);
	const client = useClientManager((s) => s.client);
	const [existing] = useState(() => new Set(payload?.memberIDs ?? emptyIDs));

	const [searchText, setSearchText] = useState('');
	const debouncedSearch = useDebounced(searchText, ListUX.searchDebounce);
	const [selection, setSelection] = useState<ReadonlySet<string>>(() => new Set());
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();

	const list = useProgressiveList<User>({
		pageSize,
		search: debouncedSearch,
		fetchPage: client
			? (search, start, limit) => client.users.listPaginated({ search, start, limit })
			: undefined
	});
	const { load } = list;

	useEffect(() => {
		void load();
	}, [load]);
	useOnChange(debouncedSearch, () => void load());

	const isMember = (user: User) => existing.has(user.id);
	const isSelected = (user: User) => selection.has(user.id);
	const toggle = (user: User) => {
		if (existing.has(user.id)) return;
		setSelection((current) => toggledSelection(current, user.id));
	};

	const save = async () => {
		const current = useClientManager.getState().client;
		if (!current || !payload || selection.size === 0) return;
		setIsSaving(true);
		setFormError(undefined);
		const userIds = mergedMemberIDs(payload.manualMemberIDs, selection);
		const successMessage =
			selection.size === 1 ? 'Member added' : `${selection.size} members added`;
		await withCleanup(
			async () => {
				try {
					await current.groups.setMembers({ id: payload.groupId, userIds });
					showToast(Toasts.success(successMessage));
					await payload.onSaved();
					nav.back();
				} catch (error) {
					const conflict = conflictMessage(error);
					setFormError(conflict?.message ?? friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	return {
		...list,
		users: list.items,
		searchText,
		setSearchText,
		isMember,
		isSelected,
		toggle,
		selectedCount: selection.size,
		canSave: selection.size > 0 && !isSaving,
		formError,
		save: () => void save(),
		cancel: nav.back
	};
}

export type AddGroupMembersModel = ReturnType<typeof useAddGroupMembers>;
