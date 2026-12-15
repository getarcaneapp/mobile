import type { ISODateString } from '../base/date';

export type WebhookTargetMode = 'selected' | 'all' | 'repository';

export interface WebhookTargets {
	targetMode?: WebhookTargetMode;
	resourceIds?: string[] | null;
	repositoryId?: string;
	branch?: string;
	changedFilesOnly?: boolean;
	skipDisabled?: boolean;
}

export interface WebhookOwnership {
	userId?: string;
	username?: string;
	apiKeyId?: string;
	apiKeyName?: string;
}

export interface Webhook extends WebhookTargets, WebhookOwnership {
	id: string;
	name: string;
	tokenPrefix: string;
	targetType: string;
	actionType: string;
	targetId: string;
	targetName?: string;
	environmentId: string;
	enabled: boolean;
	lastTriggeredAt?: ISODateString;
	createdAt: ISODateString;
}

export interface WebhookCreated extends WebhookTargets {
	id: string;
	name: string;
	token: string;
	targetType: string;
	actionType: string;
	targetId: string;
	createdAt: ISODateString;
}

export interface CreateWebhook extends WebhookTargets {
	name: string;
	targetType: string;
	actionType: string;
	targetId: string;
}

export interface UpdateWebhook extends WebhookTargets {
	enabled?: boolean;
	targetId?: string;
}
