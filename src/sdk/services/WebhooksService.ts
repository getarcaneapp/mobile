import type { EnvironmentID } from '../client/environment';
import type { RESTService } from '../http/RESTService';
import type {
	CreateWebhook,
	UpdateWebhook,
	Webhook,
	WebhookCreated
} from '../models/webhook/Webhook';
import type { PaginatedResponse } from '../pagination/PaginatedResponse';

const listPageSize = 100;

export class WebhooksService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	async list(args: { envID?: EnvironmentID } = {}): Promise<Webhook[]> {
		const path = this.rest.environmentPath(args.envID, 'webhooks');
		if ((await this.rest.transport.apiGeneration()) !== 'v3') return this.rest.get(path);
		const collected: Webhook[] = [];
		let start = 0;
		while (true) {
			const page = await this.page({ envID: args.envID, start, limit: listPageSize });
			collected.push(...page.data);
			start += page.data.length;
			if (page.data.length === 0 || start >= page.pagination.totalItems) return collected;
		}
	}

	page(args: {
		envID?: EnvironmentID;
		start: number;
		limit: number;
	}): Promise<PaginatedResponse<Webhook>> {
		return this.rest.paginated(this.rest.environmentPath(args.envID, 'webhooks'), {
			start: args.start,
			limit: args.limit
		});
	}

	create(args: { body: CreateWebhook; envID?: EnvironmentID }): Promise<WebhookCreated> {
		return this.rest.post(this.rest.environmentPath(args.envID, 'webhooks'), { body: args.body });
	}

	async update(args: { id: string; body: UpdateWebhook; envID?: EnvironmentID }): Promise<void> {
		await this.rest.patch(this.rest.environmentPath(args.envID, `webhooks/${args.id}`), {
			body: args.body
		});
	}

	delete(args: { id: string; envID?: EnvironmentID }): Promise<void> {
		return this.rest.deleteVoid(this.rest.environmentPath(args.envID, `webhooks/${args.id}`));
	}
}
