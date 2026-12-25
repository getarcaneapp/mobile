import { useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import { ResponseCache } from '@/core/networking/response-cache';
import { User, type UserPreferences } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { updateCurrentUser } from './update-current-user';

export type IconCatalog = 'selfhst' | 'dashboard-icons';

export const iconCatalogs: { value: IconCatalog; title: string }[] = [
	{ value: 'selfhst', title: 'selfh.st' },
	{ value: 'dashboard-icons', title: 'Dashboard Icons' }
];

function iconCatalog(raw: string | undefined): IconCatalog {
	return iconCatalogs.find((catalog) => catalog.value === raw)?.value ?? 'selfhst';
}

export function useAccountPreferences() {
	const user = useClientManager((s) => s.currentUser);
	const [isSaving, setIsSaving] = useState(false);
	const savingRef = useRef(false);

	const save = async (preferences: UserPreferences) => {
		const client = useClientManager.getState().client;
		if (!client || savingRef.current) return;
		savingRef.current = true;
		setIsSaving(true);
		await withCleanup(
			async () => {
				try {
					const updated = await client.rest.put('auth/me/profile', {
						body: { preferences },
						decode: User.decode
					});
					if (!updateCurrentUser(updated)) return;
					ResponseCache.invalidateAll();
					showToast(Toasts.success('Preferences saved'));
				} catch (error) {
					showToast(Toasts.error(friendlyErrorMessage(error)));
				}
			},
			() => {
				savingRef.current = false;
				setIsSaving(false);
			}
		);
	};

	return {
		isSaving,
		iconCatalog: iconCatalog(user?.preferences?.iconCatalog),
		setIconCatalog: (catalog: IconCatalog) => void save({ iconCatalog: catalog })
	};
}
