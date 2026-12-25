import type { EnvironmentID } from '@/sdk/client/environment';
import type { Webhook, WebhookCreated, WebhookTargets } from '@/sdk/models/webhook/Webhook';

export type WebhookTargetType = 'container' | 'project' | 'updater' | 'gitops';
export type WebhookActionType =
	| 'update'
	| 'start'
	| 'stop'
	| 'restart'
	| 'redeploy'
	| 'up'
	| 'down'
	| 'run'
	| 'sync';

export const webhookTargetTypes: { value: WebhookTargetType; title: string }[] = [
	{ value: 'container', title: 'Container' },
	{ value: 'project', title: 'Project' },
	{ value: 'updater', title: 'Updater' },
	{ value: 'gitops', title: 'GitOps' }
];

export function webhookTargetType(raw: string | undefined): WebhookTargetType | undefined {
	return webhookTargetTypes.find((type) => type.value === raw)?.value;
}

export function actionsForTarget(targetType: WebhookTargetType): WebhookActionType[] {
	switch (targetType) {
		case 'container':
			return ['update', 'start', 'stop', 'restart', 'redeploy'];
		case 'project':
			return ['update', 'up', 'down', 'restart', 'redeploy'];
		case 'updater':
			return ['run'];
		case 'gitops':
			return ['sync'];
	}
}

export const webhookTargetListPermissions: Record<WebhookTargetType, string | undefined> = {
	container: 'containers:list',
	project: 'projects:list',
	gitops: 'gitops:list',
	updater: undefined
};

export function isMultiTargetType(targetType: string): boolean {
	return targetType === 'project' || targetType === 'gitops';
}

export function supportsWebhookTargets(webhooks: readonly Webhook[]): boolean {
	return webhooks.some((webhook) => 'resourceIds' in webhook || webhook.targetMode !== undefined);
}

export function webhookTargetIDs(webhook: Webhook): string[] {
	if (webhook.resourceIds && webhook.resourceIds.length > 0) return webhook.resourceIds;
	return webhook.targetId ? [webhook.targetId] : [];
}

export function canEditWebhookTargets(webhook: Webhook, supportsTargets: boolean): boolean {
	return (
		supportsTargets &&
		isMultiTargetType(webhook.targetType) &&
		webhook.targetMode !== 'all' &&
		webhook.targetMode !== 'repository'
	);
}

function targetNoun(targetType: string, count: number): string {
	if (targetType === 'gitops') return count === 1 ? 'GitOps Sync' : 'GitOps Syncs';
	return count === 1 ? 'Project' : 'Projects';
}

export function webhookTargetSummary(webhook: Webhook): string | undefined {
	if (webhook.targetMode === 'all') return `All ${targetNoun(webhook.targetType, 2)}`;
	if (webhook.targetMode === 'repository')
		return `Repository: ${webhook.targetName || webhook.repositoryId || ''}`;
	const ids = webhookTargetIDs(webhook);
	if (ids.length > 1) return `${ids.length} ${targetNoun(webhook.targetType, ids.length)}`;
	return webhook.targetName || ids[0] || undefined;
}

export function webhookOwner(webhook: Webhook): string | undefined {
	if (webhook.apiKeyName || webhook.apiKeyId)
		return `API Key: ${webhook.apiKeyName || webhook.apiKeyId}`;
	if (webhook.username || webhook.userId) return `User: ${webhook.username || webhook.userId}`;
	return undefined;
}

export function webhookTargetsBody(
	ids: readonly string[],
	multiTarget: boolean
): { targetId: string } & WebhookTargets {
	if (multiTarget && ids.length > 1)
		return { targetId: '', targetMode: 'selected', resourceIds: [...ids] };
	return { targetId: ids[0] ?? '' };
}

export function webhookTargetsUpdateBody(ids: readonly string[]): WebhookTargets {
	return { targetMode: 'selected', resourceIds: [...ids] };
}

export type TargetOption = { label: string; value: string };

export function withMissingTargets(
	options: readonly TargetOption[],
	selected: readonly string[]
): TargetOption[] {
	const known = new Set(options.map((option) => option.value));
	return [
		...options,
		...selected.filter((id) => !known.has(id)).map((id) => ({ label: id, value: id }))
	];
}

export function toggleTarget(selected: readonly string[], id: string): string[] {
	return selected.includes(id) ? selected.filter((value) => value !== id) : [...selected, id];
}

export type CreateWebhookPayload = {
	supportsTargets: boolean;
	existing?: { webhook: Webhook; envID: EnvironmentID };
	onCreated: (created: WebhookCreated) => void;
	onSaved?: () => void;
};
export type WebhookTokenPayload = { name: string; token: string };
