import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { PaginationLoader } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { GitOpsSync } from '@/sdk/models/gitOps/GitOps';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import type { CreateWebhook, WebhookCreated } from '@/sdk/models/webhook/Webhook';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useChangedSinceOpen, useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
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
	webhookTargetType,
	webhookTargetTypes,
	withMissingTargets,
	type CreateWebhookPayload,
	type TargetOption,
	type WebhookActionType,
	type WebhookTargetType
} from './webhook-models';

type LoadedTargets = {
	containers: ContainerSummary[];
	projects: ProjectDetails[];
	syncs: GitOpsSync[];
};

const noTargets: LoadedTargets = { containers: [], projects: [], syncs: [] };

async function loadTargets(
	client: ArcaneClient,
	envID: EnvironmentID,
	allowed: { containers: boolean; projects: boolean; syncs: boolean }
): Promise<LoadedTargets> {
	const [containers, projects, syncs] = await Promise.all([
		allowed.containers
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.containers.list({ envID, query: { start, limit } });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => [])
			: [],
		allowed.projects
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.projects.list({ envID, query: { start, limit } });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => [])
			: [],
		allowed.syncs
			? PaginationLoader.collect(async (start, limit) => {
					const response = await client.gitops.listSyncsPaginated({ envID, start, limit });
					return { items: response.data, pagination: response.pagination };
				}).catch(() => [])
			: []
	]);
	return { containers, projects, syncs };
}

type SaveOutcome =
	| { kind: 'created'; webhook: WebhookCreated }
	| { kind: 'updated' }
	| { kind: 'failed'; message: string };

async function createWebhook(
	client: ArcaneClient,
	envID: EnvironmentID,
	body: CreateWebhook
): Promise<SaveOutcome> {
	try {
		const path = client.rest.environmentPath(envID, 'webhooks');
		return { kind: 'created', webhook: await client.rest.post<WebhookCreated>(path, { body }) };
	} catch (error) {
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function updateWebhookTargets(
	client: ArcaneClient,
	envID: EnvironmentID,
	id: string,
	selectedIDs: readonly string[]
): Promise<SaveOutcome> {
	try {
		await client.webhooks.update({ id, envID, body: webhookTargetsUpdateBody(selectedIDs) });
		return { kind: 'updated' };
	} catch (error) {
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

export function useCreateWebhook() {
	const router = useRouter();
	const { token } = useLocalSearchParams<{ token?: string }>();
	const payload = settingsPayloads.usePayload<CreateWebhookPayload>(token);
	const existing = payload?.existing;
	const [envID] = useState(
		() => existing?.envID ?? useClientManager.getState().activeEnvironmentID
	);
	const check = usePermissionCheck();
	const canList = (type: WebhookTargetType) => {
		const permission = webhookTargetListPermissions[type];
		return permission === undefined || check(permission, envID);
	};
	const [name, setName] = useState(existing?.webhook.name ?? '');
	const [targetType, setTargetTypeState] = useState<WebhookTargetType>(
		() =>
			webhookTargetType(existing?.webhook.targetType) ??
			webhookTargetTypes.find((type) => canList(type.value))?.value ??
			'updater'
	);
	const [actionType, setActionType] = useState<WebhookActionType>(
		() => actionsForTarget(targetType)[0] ?? 'update'
	);
	const [selectedIDs, setSelectedIDs] = useState<string[]>(() =>
		existing ? webhookTargetIDs(existing.webhook) : []
	);
	const [isLoading, setIsLoading] = useState(false);
	const [formError, setFormError] = useFormError();
	const [loaded, setLoaded] = useState<{ key: string; targets: LoadedTargets }>();

	const canListContainers = canList('container');
	const canListProjects = canList('project');
	const canListSyncs = canList('gitops');
	const targetsKey = [canListContainers, canListProjects, canListSyncs].join();
	const loadingTargets = loaded?.key !== targetsKey;
	const { containers, projects, syncs } = loadingTargets ? noTargets : loaded.targets;

	const isEditing = existing !== undefined;
	const multiTarget = (payload?.supportsTargets ?? false) && isMultiTargetType(targetType);
	const needsTargetId = targetType !== 'updater';
	const targetID = selectedIDs[0] ?? '';
	const targetTypes = webhookTargetTypes.filter((type) => canList(type.value));
	const hasChanges = useChangedSinceOpen({
		name,
		targetType,
		actionType,
		selectedIDs: [...selectedIDs].sort()
	});
	const leave = useUnsavedChanges(hasChanges);

	const setTargetType = (next: WebhookTargetType) => {
		if (next === targetType) return;
		setTargetTypeState(next);
		setActionType(actionsForTarget(next)[0] ?? 'update');
		setSelectedIDs([]);
	};

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!client) return;
		let cancelled = false;
		void loadTargets(client, envID, {
			containers: canListContainers,
			projects: canListProjects,
			syncs: canListSyncs
		}).then((targets) => {
			if (!cancelled) setLoaded({ key: targetsKey, targets });
		});
		return () => {
			cancelled = true;
		};
	}, [envID, targetsKey, canListContainers, canListProjects, canListSyncs]);

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || isLoading) return;
		setIsLoading(true);
		setFormError(undefined);
		const outcome = await (existing
			? updateWebhookTargets(client, envID, existing.webhook.id, selectedIDs)
			: createWebhook(client, envID, {
					actionType,
					name,
					targetType,
					...(needsTargetId ? webhookTargetsBody(selectedIDs, multiTarget) : { targetId: '' })
				}));
		setIsLoading(false);
		switch (outcome.kind) {
			case 'failed':
				setFormError(outcome.message);
				return;
			case 'updated':
				showToast(Toasts.success('Webhook updated'));
				payload?.onSaved?.();
				break;
			case 'created':
				showToast(Toasts.success('Webhook created'));
				payload?.onCreated(outcome.webhook);
				break;
		}
		leave();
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
		formError,
		saveDisabled: name === '' || isLoading || (needsTargetId && selectedIDs.length === 0),
		save: () => void save(),
		cancel: () => {
			if (router.canGoBack()) router.back();
		}
	};
}

export type CreateWebhookModel = ReturnType<typeof useCreateWebhook>;
