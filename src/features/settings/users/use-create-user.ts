import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import { Role } from '@/sdk/models/role/Role';
import type { CreateUser } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { collectAllRoles } from '../rbac/rbac-models';
import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

export type CreateUserPayload = { onSuccess: () => Promise<void> };

export function useCreateUser() {
	const nav = useSettingsNavigation();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<CreateUserPayload>(token);

	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [email, setEmail] = useState('');
	const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
	const [pickedRoleId, setPickedRoleId] = useState<string>();
	const [isLoadingRoles, setIsLoadingRoles] = useState(
		() => useClientManager.getState().client !== undefined
	);
	const [isLoading, setIsLoading] = useState(false);
	const [formError, setFormError] = useFormError();

	const defaultRoleId =
		(availableRoles.find((role) => role.id === Role.BuiltIn.viewer) ?? availableRoles[0])?.id ?? '';
	const selectedRoleId = pickedRoleId ?? defaultRoleId;
	const leave = useUnsavedChanges(
		username !== '' || password !== '' || email !== '' || selectedRoleId !== defaultRoleId
	);
	const canCreate = username !== '' && password !== '' && !isLoading && selectedRoleId !== '';

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!client) return;
		let cancelled = false;
		collectAllRoles(client)
			.then((roles) => {
				if (cancelled) return;
				setAvailableRoles(roles);
			})
			.catch((error: unknown) => {
				if (!cancelled) setFormError(friendlyErrorMessage(error));
			})
			.finally(() => {
				if (!cancelled) setIsLoadingRoles(false);
			});
		return () => {
			cancelled = true;
		};
	}, [setFormError]);

	const createUser = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsLoading(true);
		setFormError(undefined);
		const body: CreateUser = {
			username,
			password,
			displayName: undefined,
			email: email === '' ? undefined : email
		};
		await withCleanup(
			async () => {
				try {
					const created = await client.users.create({ body });
					try {
						await client.users.setRoleAssignments({
							userId: created.id,
							assignments: [{ roleId: selectedRoleId }]
						});
					} catch (error) {
						showToast(
							Toasts.error(
								`User created, but the role could not be assigned: ${friendlyErrorMessage(error)}`
							)
						);
						if (payload) await payload.onSuccess();
						leave();
						return;
					}
					showToast(Toasts.success('User created'));
					if (payload) await payload.onSuccess();
					leave();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	};

	return {
		username,
		setUsername,
		password,
		setPassword,
		email,
		setEmail,
		availableRoles,
		selectedRoleId,
		setSelectedRoleId: setPickedRoleId,
		isLoadingRoles,
		formError,
		canCreate,
		create: () => void createUser(),
		cancel: nav.back
	};
}

export type CreateUserModel = ReturnType<typeof useCreateUser>;
