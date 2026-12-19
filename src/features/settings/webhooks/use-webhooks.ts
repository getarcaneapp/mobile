import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { CachedClient } from '@/core/networking/cached-client';
import { resourcePage } from '@/core/networking/pagination-loader';
import { cachedClient } from '@/core/networking/use-cached-client';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { UpdateWebhook, Webhook } from '@/sdk/models/webhook/Webhook';
import { parseArcaneDate } from '@/sdk/models/base/date';
import { useClientManager } from '@/stores/client-manager';
import { useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { useNotificationEventSupport } from '../notifications/notification-event-support';
import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';
import {
	canEditWebhookTargets,
	supportsWebhookTargets,
	type CreateWebhookPayload,
	type WebhookTokenPayload
} from './webhook-models';

export function webhookIcon(targetType: string): string {
	switch (targetType) {
		case 'container':
			return 'shippingbox';
		case 'project':
			return 'folder';
		case 'updater':
			return 'arrow.triangle.2.circlepath';
		case 'gitops':
			return 'arrow.triangle.branch';
		default:
			return 'link';
	}
}

export function capitalized(value: string): string {
	return value.replace(
		/\w\S*/g,
		(word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
	);
}

export function relativeStyle(value: string): string | undefined {
	const date = parseArcaneDate(value);
	if (!date) return undefined;
	let seconds = Math.max(0, Math.floor(Math.abs(Date.now() - date.getTime()) / 1000));
	const units: [number, string][] = [
		[86400 * 365, 'yr'],
		[86400 * 30, 'mo'],
		[86400 * 7, 'wk'],
		[86400, 'day'],
		[3600, 'hr'],
		[60, 'min'],
		[1, 'sec']
	];
	const parts: string[] = [];
	for (const [size, unit] of units) {
		if (parts.length === 2) break;
		const count = Math.floor(seconds / size);
		if (count === 0 && parts.length === 0) continue;
		if (count === 0) break;
		seconds -= count * size;
		parts.push(`${count} ${unit}${unit === 'day' && count !== 1 ? 's' : ''}`);
	}
	return parts.length === 0 ? '0 sec' : parts.join(', ');
}

async function fetchWebhooks(
	client: ArcaneClient,
	cached: CachedClient,
	envID: EnvironmentID
): Promise<Webhook[]> {
	const path = client.rest.environmentPath(envID, 'webhooks');
	if ((await client.apiGeneration()) !== 'v3') return cached.getList<Webhook>(path, envID);
	return cached.getAllPages(path, envID, async (start, limit, signal) =>
		resourcePage(await client.withSignal(signal).webhooks.page({ envID, start, limit }))
	);
}

function presentError(message: string) {
	showToast(Toasts.error(message));
}

export function useWebhooks() {
	const navigation = useSettingsNavigation();
	const client = useClientManager((s) => s.client);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const [webhooks, setWebhooks] = useState<Webhook[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [pendingDelete, setPendingDelete] = useState<Webhook>();
	const canCreate = usePermission('webhooks:create');
	const canUpdate = usePermission('webhooks:update');
	const canDelete = usePermission('webhooks:delete');
	const serverSupport = useNotificationEventSupport();
	const supportsTargets = serverSupport.deployments || supportsWebhookTargets(webhooks);
	const webhooksRef = useRef(webhooks);
	useLayoutEffect(() => {
		webhooksRef.current = webhooks;
	});

	const loadGeneration = useRef(0);
	const loadedEnvironmentID = useRef<EnvironmentID | undefined>(undefined);

	const loadWebhooks = useCallback(async () => {
		const manager = useClientManager.getState();
		const cached = cachedClient();
		if (!manager.client || !cached) return;
		const envID = manager.activeEnvironmentID;
		const generation = loadGeneration.current + 1;
		loadGeneration.current = generation;
		const isCurrent = () =>
			generation === loadGeneration.current &&
			useClientManager.getState().activeEnvironmentID === envID;
		if (loadedEnvironmentID.current !== envID) {
			loadedEnvironmentID.current = envID;
			webhooksRef.current = [];
			setWebhooks([]);
		}
		if (webhooksRef.current.length === 0) setIsLoading(true);
		const client = manager.client;
		await withCleanup(
			async () => {
				try {
					const loaded = await fetchWebhooks(client, cached, envID);
					if (isCurrent()) setWebhooks(loaded);
				} catch (error) {
					if (isCurrent()) presentError(friendlyErrorMessage(error));
				}
			},
			() => {
				if (generation === loadGeneration.current) setIsLoading(false);
			}
		);
	}, []);

	useEffect(() => {
		void loadWebhooks();
	}, [loadWebhooks, client, activeEnvironmentID]);

	const rowsEnvironmentID = () =>
		loadedEnvironmentID.current ?? useClientManager.getState().activeEnvironmentID;

	const invalidateWebhookCaches = (envID: EnvironmentID) => {
		const manager = useClientManager.getState();
		const cached = cachedClient();
		if (!cached || !manager.client) return;
		cached.invalidate(envID, [manager.client.rest.environmentPath(envID, 'webhooks') + '*']);
	};

	const deleteWebhook = async (webhook: Webhook) => {
		const manager = useClientManager.getState();
		if (!manager.client) return;
		const envID = rowsEnvironmentID();
		try {
			await manager.client.webhooks.delete({ id: webhook.id, envID });
			if (loadedEnvironmentID.current === envID)
				setWebhooks((current) => current.filter((item) => item.id !== webhook.id));
			invalidateWebhookCaches(envID);
			showToast(Toasts.success('Webhook deleted'));
		} catch (error) {
			presentError(friendlyErrorMessage(error));
		}
	};

	const toggleWebhook = async (webhook: Webhook) => {
		const manager = useClientManager.getState();
		if (!manager.client) return;
		const successMessage = webhook.enabled ? 'Webhook disabled' : 'Webhook enabled';
		const envID = rowsEnvironmentID();
		try {
			const body: UpdateWebhook = { enabled: !webhook.enabled };
			const path = manager.client.rest.environmentPath(envID, `webhooks/${webhook.id}`);
			await manager.client.transport.rawRequest(path, { method: 'PATCH', body });
			invalidateWebhookCaches(envID);
			await loadWebhooks();
			showToast(Toasts.success(successMessage));
		} catch (error) {
			presentError(friendlyErrorMessage(error));
		}
	};

	useItemDeleteConfirmation(pendingDelete, setPendingDelete, (webhook) => ({
		title: 'Delete Webhook',
		message: `Delete “${webhook.name}”? This cannot be undone.`,
		icon: 'trash',
		actions: [{ title: 'Delete', action: () => void deleteWebhook(webhook) }]
	}));

	const pendingToken = useRef<WebhookTokenPayload | undefined>(undefined);
	const isFocused = useRef(false);
	const presentPendingToken = useCallback(() => {
		const token = pendingToken.current;
		if (!token || !isFocused.current) return;
		pendingToken.current = undefined;
		navigation.push('settings/webhooks/token', { token: settingsPayloads.put(token) });
	}, [navigation]);
	useFocusEffect(
		useCallback(() => {
			isFocused.current = true;
			const timer = setTimeout(presentPendingToken, 350);
			return () => {
				isFocused.current = false;
				clearTimeout(timer);
			};
		}, [presentPendingToken])
	);

	const showCreateSheet = () => {
		const payload: CreateWebhookPayload = {
			supportsTargets,
			onCreated: (created) => {
				pendingToken.current = { name: created.name, token: created.token };
				presentPendingToken();
				void loadWebhooks();
			}
		};
		navigation.push('settings/webhooks/create', { token: settingsPayloads.put(payload) });
	};

	const showEditSheet = (webhook: Webhook) => {
		const payload: CreateWebhookPayload = {
			supportsTargets,
			existing: { webhook, envID: rowsEnvironmentID() },
			onCreated: () => undefined,
			onSaved: () => {
				invalidateWebhookCaches(rowsEnvironmentID());
				void loadWebhooks();
			}
		};
		navigation.push('settings/webhooks/create', { token: settingsPayloads.put(payload) });
	};

	return {
		webhooks,
		isLoading,
		loadWebhooks,
		canCreate,
		canUpdate,
		canDelete,
		canEditTargets: (webhook: Webhook) =>
			canUpdate && canEditWebhookTargets(webhook, supportsTargets),
		showCreateSheet,
		showEditSheet,
		toggleWebhook: (webhook: Webhook) => void toggleWebhook(webhook),
		requestDelete: setPendingDelete
	};
}

export type WebhooksModel = ReturnType<typeof useWebhooks>;
