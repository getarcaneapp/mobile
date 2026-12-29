import { useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { useSettingsNavigation } from '../shared/settings-routes';
import { updateCurrentUser } from './update-current-user';

export type PendingSignOut = 'signOut' | 'signOutAndChangeServer';

export const minimumPasswordLength = 8;

async function signOut(): Promise<boolean> {
	await useClientManager.getState().logout();
	return useClientManager.getState().authState !== 'authenticated';
}

export function useProfile() {
	const user = useClientManager((s) => s.currentUser);
	const supportsPost26MobileFeatures = useClientManager((s) => s.supportsPost26MobileFeatures);
	const navigation = useSettingsNavigation();

	const [displayNameDraft, setDisplayName] = useState<string>();
	const [emailDraft, setEmail] = useState<string>();
	const displayName = displayNameDraft ?? user?.displayName ?? '';
	const email = emailDraft ?? user?.email ?? '';

	const [currentPassword, setCurrentPassword] = useState('');
	const [newPassword, setNewPassword] = useState('');
	const [confirmPassword, setConfirmPassword] = useState('');

	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const [pendingSignOut, setPendingSignOut] = useState<PendingSignOut>();

	const isOIDCUser = !!user?.oidcSubjectId;

	const profileChanged =
		!!user &&
		!isOIDCUser &&
		(displayName.trim() !== (user.displayName ?? '') || email.trim() !== (user.email ?? ''));
	const wantsPasswordChange =
		currentPassword !== '' || newPassword !== '' || confirmPassword !== '';
	const passwordValid =
		currentPassword !== '' &&
		newPassword.length >= minimumPasswordLength &&
		newPassword === confirmPassword;
	const hasChanges = profileChanged || wantsPasswordChange;
	const leave = useUnsavedChanges(hasChanges);
	const canSave = hasChanges && (!wantsPasswordChange || passwordValid);

	const passwordFooter =
		newPassword !== '' && newPassword.length < minimumPasswordLength
			? 'New password must be at least 8 characters.'
			: confirmPassword !== '' && newPassword !== confirmPassword
				? "Passwords don't match."
				: 'Leave blank to keep your current password.';

	const revertChanges = () => {
		setDisplayName(undefined);
		setEmail(undefined);
		setCurrentPassword('');
		setNewPassword('');
		setConfirmPassword('');
		setFormError(undefined);
	};

	const save = async () => {
		const { client, currentUser } = useClientManager.getState();
		if (!client || !currentUser) return;
		setIsSaving(true);
		setFormError(undefined);
		const changesPassword = wantsPasswordChange && passwordValid;
		await withCleanup(
			async () => {
				try {
					let savedSomething = false;
					if (profileChanged) {
						const updated = await client.users.update({
							id: currentUser.id,
							body: { displayName: displayName.trim(), email: email.trim() }
						});
						if (!updateCurrentUser(updated)) return;
						setDisplayName((draft) => (draft === displayNameDraft ? undefined : draft));
						setEmail((draft) => (draft === emailDraft ? undefined : draft));
						savedSomething = true;
					}
					if (changesPassword) {
						await client.auth.changePassword({ currentPassword, newPassword });
						setCurrentPassword('');
						setNewPassword('');
						setConfirmPassword('');
						savedSomething = true;
					}
					if (savedSomething) showToast(Toasts.success('Account updated'));
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsSaving(false)
		);
	};

	useItemDeleteConfirmation(pendingSignOut, setPendingSignOut, (action) =>
		action === 'signOut'
			? {
					title: 'Sign Out',
					message: "You'll be signed out of this server.",
					icon: 'rectangle.portrait.and.arrow.right',
					actions: [
						{
							title: 'Sign Out',
							action: () => leave(signOut)
						}
					],
					dismissOnConfirm: false
				}
			: {
					title: 'Change Server',
					message: "You'll be signed out and asked for a new server URL.",
					icon: 'link',
					actions: [
						{
							title: 'Sign Out & Change Server',
							action: () =>
								leave(
									() =>
										void (async () => {
											await useClientManager.getState().logout();
											useClientManager.setState({ authState: 'setup' });
										})()
								)
						}
					],
					dismissOnConfirm: false
				}
	);

	return {
		user,
		isOIDCUser,
		isAdmin: user ? User.isAdmin(user) : false,
		headline: user?.displayName ? user.displayName : (user?.username ?? '—'),
		handle: `@${user?.username ?? '—'}`,
		readOnlyDisplayName: user?.displayName ? user.displayName : '—',
		readOnlyEmail: user?.email ? user.email : '—',
		showsPreferences: user?.preferences !== undefined,
		showsSecurity: supportsPost26MobileFeatures,

		displayName,
		setDisplayName,
		email,
		setEmail,
		currentPassword,
		setCurrentPassword,
		newPassword,
		setNewPassword,
		confirmPassword,
		setConfirmPassword,
		passwordFooter,

		isSaving,
		formError,
		canSave,
		hasChanges,
		save: () => void save(),
		revertChanges,

		requestSignOut: setPendingSignOut,

		openPreferences: () => navigation.push('settings/profile/preferences'),
		openPasskeys: () => navigation.push('settings/profile/passkeys'),
		openConnectionProfiles: () => navigation.push('settings/profile/connection-profiles')
	};
}

export type ProfileModel = ReturnType<typeof useProfile>;
