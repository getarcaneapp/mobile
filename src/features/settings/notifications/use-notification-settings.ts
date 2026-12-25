import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import {
	NotificationSettings,
	type NotificationProvider
} from '@/sdk/models/notification/Notification';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';
import { notificationProviders, providerDisplayName } from './notification-provider-models';

export const notificationProviderRoute = 'settings/notifications/provider';

export type NotificationProviderFormPayload = {
	provider: NotificationProvider;
	existing: NotificationSettings | undefined;
	environmentID: EnvironmentID;
	onSaved: () => Promise<void>;
};

export function useNotificationSettings() {
	const client = useClientManager((s) => s.client);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const supportsPost26Features = useClientManager((s) => s.supportsPost26MobileFeatures);
	const navigation = useSettingsNavigation();

	const [loaded, setLoaded] = useState<{
		client: ArcaneClient;
		environmentID: EnvironmentID;
		providers: NotificationSettings[];
	}>();
	const configuredProviders =
		loaded && loaded.client === client && loaded.environmentID === activeEnvironmentID
			? loaded.providers
			: [];
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [pendingDeleteProvider, setPendingDeleteProvider] = useState<NotificationProvider>();

	const availableProviders = notificationProviders(supportsPost26Features);
	const configuredResponse = (provider: NotificationProvider) =>
		configuredProviders.find((settings) => NotificationSettings.provider(settings) === provider);

	const loadRequest = useRef(0);
	const loadProviders = useCallback(async () => {
		if (!client) return;
		loadRequest.current += 1;
		const request = loadRequest.current;
		setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					const providers = await client.notifications.listSettings({
						envID: activeEnvironmentID
					});
					if (request === loadRequest.current)
						setLoaded({ client, environmentID: activeEnvironmentID, providers });
				} catch (error) {
					if (request === loadRequest.current) setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => {
				if (request === loadRequest.current) setIsLoading(false);
			}
		);
	}, [client, activeEnvironmentID]);

	const latestLoad = useRef(loadProviders);
	useLayoutEffect(() => {
		latestLoad.current = loadProviders;
	});

	useEffect(() => {
		void loadProviders();
	}, [loadProviders]);

	const deleteProvider = useCallback(
		async (provider: NotificationProvider) => {
			if (!client) return;
			try {
				await client.notifications.deleteSettings({
					provider,
					envID: activeEnvironmentID
				});
				showToast(Toasts.success('Notification provider deleted'));
				await latestLoad.current();
			} catch (error) {
				setErrorMessage(friendlyErrorMessage(error));
			}
		},
		[client, activeEnvironmentID]
	);

	useItemDeleteConfirmation(pendingDeleteProvider, setPendingDeleteProvider, (provider) => ({
		title: 'Delete Provider',
		message: `Remove the “${providerDisplayName[provider]}” notification provider? You'll stop receiving its notifications.`,
		icon: 'trash',
		actions: [{ title: 'Delete', action: () => void deleteProvider(provider) }]
	}));

	const openProvider = (provider: NotificationProvider) => {
		const payload: NotificationProviderFormPayload = {
			provider,
			existing: configuredResponse(provider),
			environmentID: activeEnvironmentID,
			onSaved: () => latestLoad.current()
		};
		navigation.push(notificationProviderRoute, {
			provider,
			payload: settingsPayloads.put(payload)
		});
	};

	return {
		availableProviders,
		configuredResponse,
		hasConfiguredProviders: configuredProviders.length > 0,
		isLoading,
		errorMessage,
		dismissError: () => setErrorMessage(undefined),
		loadProviders,
		requestDelete: setPendingDeleteProvider,
		openProvider
	};
}
