import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { User, type UpdateUser, type UserGroupSummary } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { useSupportsGroups } from '../rbac/rbac-models';
import type { UserRoleAssignmentsPayload } from '../rbac/use-user-role-assignments';
import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

export type UserDetailPayload = { user: User; onUpdate: () => Promise<void> };

export function useUserDetail() {
	const nav = useSettingsNavigation();
	const params = useLocalSearchParams<{ id?: string; token?: string }>();
	const payload = settingsPayloads.usePayload<UserDetailPayload>(params.token);
	const [user, setUser] = useState<User | undefined>(payload?.user);

	const [email, setEmail] = useState(payload?.user.email ?? '');
	const [displayName, setDisplayName] = useState(payload?.user.displayName ?? '');
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const supportsGroups = useSupportsGroups();

	useEffect(() => {
		if (user || !params.id) return;
		const client = useClientManager.getState().client;
		if (!client) return;
		let cancelled = false;
		client.users
			.get({ id: params.id })
			.then((loaded) => {
				if (cancelled) return;
				setUser(loaded);
				setEmail(loaded.email ?? '');
				setDisplayName(loaded.displayName ?? '');
			})
			.catch((error: unknown) => {
				if (!cancelled) setFormError(friendlyErrorMessage(error));
			});
		return () => {
			cancelled = true;
		};
	}, [user, params.id, setFormError]);

	const hasChanges =
		user !== undefined &&
		(email !== (user.email ?? '') || displayName !== (user.displayName ?? ''));
	const leave = useUnsavedChanges(hasChanges);

	const revertChanges = () => {
		if (!user) return;
		setEmail(user.email ?? '');
		setDisplayName(user.displayName ?? '');
		setFormError(undefined);
	};

	const saveUser = async () => {
		const client = useClientManager.getState().client;
		if (!client || !user) return;
		setIsSaving(true);
		setFormError(undefined);
		const body: UpdateUser = {
			displayName: displayName === (user.displayName ?? '') ? undefined : displayName,
			email: email === (user.email ?? '') ? undefined : email
		};
		const notifyUpdate = async () => {
			await payload?.onUpdate();
		};
		await withCleanup(
			async () => {
				try {
					await client.users.update({ id: user.id, body });
					showToast(Toasts.success('User updated'));
					await notifyUpdate();
					leave();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	const openRoleAssignments = () => {
		if (!user) return;
		const handoff: UserRoleAssignmentsPayload = { user };
		nav.push('settings/rbac/user-role-assignments', {
			userId: user.id,
			token: settingsPayloads.put(handoff)
		});
	};

	const openGroup = (group: UserGroupSummary) => {
		nav.push('settings/rbac/group', { id: group.id });
	};

	return {
		user,
		groups: supportsGroups ? (user?.groups ?? []) : [],
		isLdapManaged: user !== undefined && User.isLdapManaged(user),
		openGroup,
		title: user ? (user.displayName ? user.displayName : user.username) : '',
		email,
		setEmail,
		displayName,
		setDisplayName,
		isSaving,
		formError,
		hasChanges,
		revertChanges,
		save: () => void saveUser(),
		openRoleAssignments
	};
}

export type UserDetailModel = ReturnType<typeof useUserDetail>;
