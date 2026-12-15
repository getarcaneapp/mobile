import type { QueryItem } from '../client/url';
import type { RESTService } from '../http/RESTService';
import { ResourceSearchResponse } from '../models/search/ResourceSearch';

export class SearchService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	async resources(args: {
		query: string;
		environmentIDs?: string[];
		types?: string[];
		limit?: number;
		signal?: AbortSignal;
	}): Promise<ResourceSearchResponse> {
		const query: QueryItem[] = [{ name: 'query', value: args.query }];
		if (args.environmentIDs?.length)
			query.push({ name: 'environments', value: args.environmentIDs.join(',') });
		if (args.types?.length) query.push({ name: 'types', value: args.types.join(',') });
		if (args.limit !== undefined) query.push({ name: 'limit', value: String(args.limit) });
		const text = await this.rest.transport.rawRequest('search', { query, signal: args.signal });
		return this.rest.transport.decode(text, ResourceSearchResponse.decode);
	}
}
