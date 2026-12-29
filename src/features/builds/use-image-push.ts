import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { PaginationLoader, resourcePage } from '@/core/networking/pagination-loader';
import { useSettingsNavigation } from '@/features/settings/shared/settings-routes';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerRegistry } from '@/sdk/models/containerRegistry/ContainerRegistry';
import { Permission } from '@/sdk/models/role/Permission';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';

import { noEnabledRegistries, pushBlocker, pushDestination, type PushDraft } from './image-push';

type LoadedRegistries = { registries?: ContainerRegistry[]; errorMessage?: string };

export function useImagePush(environmentID: EnvironmentID, draft: PushDraft, enabled: boolean) {
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.apiGeneration);
	const isAdmin = useClientManager((s) => (s.currentUser ? User.isAdmin(s.currentUser) : false));
	const hasPushPermission = usePermission(Permission.Images.push, environmentID);
	const canListRegistries = usePermission(Permission.Registries.list, null);
	const navigation = useSettingsNavigation();
	const [loaded, setLoaded] = useState<LoadedRegistries>();
	const registries = loaded?.registries;
	const blocker = pushBlocker({ generation, hasPushPermission, canListRegistries, registries });
	const canLoad = enabled && canListRegistries;

	const load = useCallback(() => {
		if (!client || !canLoad) return;
		let cancelled = false;
		PaginationLoader.collect(async (start, limit) =>
			resourcePage(await client.registries.listPaginated({ start, limit }))
		).then(
			(all) => {
				if (!cancelled) setLoaded({ registries: all.filter((registry) => registry.enabled) });
			},
			(error: unknown) => {
				if (!cancelled) setLoaded({ errorMessage: friendlyErrorMessage(error) });
			}
		);
		return () => {
			cancelled = true;
		};
	}, [client, canLoad]);
	useFocusEffect(load);

	if (!enabled) return undefined;
	return {
		blocker,
		destination: registries && !blocker ? pushDestination(draft, registries) : undefined,
		isLoading: !blocker && !loaded,
		errorMessage: blocker ? undefined : loaded?.errorMessage,
		retry: () => {
			setLoaded(undefined);
			load();
		},
		openRegistries:
			blocker === noEnabledRegistries && isAdmin
				? () => navigation.push('containerRegistries')
				: undefined
	};
}

export type ImagePushModel = NonNullable<ReturnType<typeof useImagePush>>;
