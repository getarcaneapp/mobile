import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { hasPermission, usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { PaginationLoader } from '@/core/networking/pagination-loader';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { GitOpsSync } from '@/sdk/models/gitOps/GitOps';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import type { CreateWebhook, WebhookCreated } from '@/sdk/models/webhook/Webhook';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';
import { containerDisplayName } from '@/features/containers/container-model';

import { settingsPayloads } from '../shared/settings-routes';
import {
	actionsForTarget,
	isMultiTargetType,
	toggleTarget,
	webhookTargetIDs,
	webhookTargetListPermissions,
	webhookTargetsBody,
	webhookTargetsUpdateBody,
	webhookTargetTypes,
	withMissingTargets,
	type CreateWebhookPayload,
	type TargetOption,
	type WebhookActionType,
	type WebhookTargetType
} from './webhook-models';

export function useCreateWebhook() {
	const router = useRouter();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<CreateWebhookPayload>(token);
	const existing = payload?.existing;
	const check = usePermissionCheck();
	const canList = (type: WebhookTargetType) => {
		const permission = webhookTargetListPermissions[type];
		return permission === undefined || check(permission, existing?.envID);
	};
	const [name, setName] = useState(existing?.webhook.name ?? '');
	const [targetType, setTargetTypeState] = useState<WebhookTargetType>(
		() =>
			(existing?.webhook.targetType as WebhookTargetType | undefined) ??
			webhookTargetTypes.find((type) => canList(type.value))?.value ??
			'updater'
	);
	const [actionType, setActionType] = useState<WebhookActionType>(
		() =>
			(existing?.webhook.actionType as WebhookActionType | undefined) ??
			actionsForTarget(targetType)[0] ??
			'update'
	);
	const [selectedIDs, setSelectedIDs] = useState<string[]>(() =>
		existing ? webhookTargetIDs(existing.webhook) : []
	);
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [containers, setContainers] = useState<ContainerSummary[]>([]);
	const [projects, setProjects] = useState<ProjectDetails[]>([]);
	const [syncs, setSyncs] = useState<GitOpsSync[]>([]);
	const [loadingTargets, setLoadingTargets] = useState(false);

	const isEditing = existing !== undefined;
	const multiTarget = (payload?.supportsTargets ?? false) && isMultiTargetType(targetType);
	const needsTargetId = targetType !== 'updater';
	const targetID = selectedIDs[0] ?? '';
	const targetTypes = webhookTargetTypes.filter((type) => canList(type.value));
	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const setTargetType = (next: WebhookTargetType) => {
		if (next === targetType) return;
		setTargetTypeState(next);
		setActionType(actionsForTarget(next)[0] ?? 'update');
		setSelectedIDs([]);
	};

	useEffect(() => {
		const manager = useClientManager.getState();
		const client = manager.client;
		if (!client) return;
		const envID = existing?.envID ?? manager.activeEnvironmentID;
		const allowed = (permission: string) => hasPermission(permission, envID);
		setLoadingTargets(true);
		const containersResult = allowed('containers:list')
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.containers.list({ envID, query: { start, limit } });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => undefined)
			: undefined;
		const projectsResult = allowed('projects:list')
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.projects.list({ envID, query: { start, limit } });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => undefined)
			: undefined;
		const syncsResult = allowed('gitops:list')
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.gitops.listSyncsPaginated({ envID, start, limit });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => undefined)
			: undefined;
		void Promise.all([containersResult, projectsResult, syncsResult]).then(
			([loadedContainers, loadedProjects, loadedSyncs]) => {
				setContainers(loadedContainers ?? []);
				setProjects(loadedProjects ?? []);
				setSyncs(loadedSyncs ?? []);
				setLoadingTargets(false);
			}
		);
	}, [existing?.envID]);

	const save = async () => {
		const manager = useClientManager.getState();
		const client = manager.client;
		if (!client) return;
		setIsLoading(true);
		setErrorMessage(undefined);
		const notifyCreated = (created: WebhookCreated) => {
			payload?.onCreated(created);
		};
		const notifySaved = () => {
			payload?.onSaved?.();
		};
		await withCleanup(
			async () => {
				try {
					if (existing) {
						await client.webhooks.update({
							id: existing.webhook.id,
							envID: existing.envID,
							body: webhookTargetsUpdateBody(selectedIDs)
						});
						showToast(Toasts.success('Webhook updated'));
						notifySaved();
						dismiss();
						return;
					}
					const body: CreateWebhook = {
						actionType,
						name,
						targetType,
						...(needsTargetId ? webhookTargetsBody(selectedIDs, multiTarget) : { targetId: '' })
					};
					const path = client.rest.environmentPath(manager.activeEnvironmentID, 'webhooks');
					const created = await client.rest.post<WebhookCreated>(path, { body });
					showToast(Toasts.success('Webhook created'));
					notifyCreated(created);
					dismiss();
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	};

	const projectOptions: TargetOption[] = projects.map((project) => ({
		label: project.name,
		value: project.id
	}));
	const syncOptions: TargetOption[] = syncs.map((sync) => ({ label: sync.name, value: sync.id }));
	const multiOptions = withMissingTargets(
		targetType === 'gitops' ? syncOptions : projectOptions,
		loadingTargets ? [] : selectedIDs
	);

	return {
		isEditing,
		name,
		setName,
		targetType,
		setTargetType,
		targetTypes,
		actionType,
		setActionType,
		actions: actionsForTarget(targetType),
		targetId: targetID,
		setTargetId: (id: string) => setSelectedIDs(id === '' ? [] : [id]),
		multiTarget,
		multiOptions: multiOptions.map((option) => ({
			...option,
			id: option.value,
			checked: selectedIDs.includes(option.value)
		})),
		selectedCount: selectedIDs.length,
		toggleTarget: (id: string) => setSelectedIDs((current) => toggleTarget(current, id)),
		targetsTitle: targetType === 'gitops' ? 'GitOps Syncs' : 'Projects',
		needsTargetId,
		loadingTargets,
		containerOptions: containers.map((container) => ({
			label: containerDisplayName(container),
			value: container.id
		})),
		projectOptions,
		syncOptions,
		errorMessage,
		saveDisabled: name === '' || isLoading || (needsTargetId && selectedIDs.length === 0),
		save: () => void save(),
		cancel: dismiss
	};
}

export type CreateWebhookModel = ReturnType<typeof useCreateWebhook>;
