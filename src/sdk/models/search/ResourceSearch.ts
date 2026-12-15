import { D, decodeArray, object } from '../base/decoding';
import type { EnvironmentFailure } from '../../pagination/PaginatedResponse';

export type ResourceSearchType =
	| 'container'
	| 'project'
	| 'image'
	| 'image-build'
	| 'volume'
	| 'network'
	| 'backup'
	| 'gitops-sync'
	| 'webhook'
	| 'swarm-service'
	| 'swarm-stack'
	| 'swarm-node'
	| 'swarm-config'
	| 'swarm-secret'
	| 'podman-pod'
	| 'podman-quadlet'
	| 'podman-secret'
	| 'template'
	| 'registry'
	| 'git-repository'
	| 'variable'
	| 'agent'
	| 's3-destination'
	| 'user'
	| 'group'
	| 'role'
	| 'api-key'
	| (string & {});

export interface ResourceSearchResult {
	type: ResourceSearchType;
	id: string;
	name: string;
	detail?: string;
	environmentId?: string;
	targetType?: string;
	targetId?: string;
	createdAt?: string;
}

export interface ResourceSearchResponse {
	results: ResourceSearchResult[];
	failedEnvironments: EnvironmentFailure[];
}

function decodeFailure(raw: unknown): EnvironmentFailure {
	const o = object(raw, 'EnvironmentFailure');
	const environment = object(o.environment ?? {}, 'EnvironmentFailure.environment');
	return {
		environment: {
			id: D.optString(environment, 'id') ?? '',
			name: D.optString(environment, 'name')
		},
		message: D.optString(o, 'message')
	};
}

export const ResourceSearchResult = {
	decode(this: void, raw: unknown): ResourceSearchResult {
		const o = object(raw, 'ResourceSearchResult');
		return {
			type: D.string(o, 'type'),
			id: D.string(o, 'id'),
			name: D.optString(o, 'name') ?? '',
			detail: D.optString(o, 'detail') || undefined,
			environmentId: D.optString(o, 'environmentId') || undefined,
			targetType: D.optString(o, 'targetType') || undefined,
			targetId: D.optString(o, 'targetId') || undefined,
			createdAt: D.optString(o, 'createdAt') || undefined
		};
	}
} as const;

export const ResourceSearchResponse = {
	decode(this: void, raw: unknown): ResourceSearchResponse {
		const o = object(raw, 'ResourceSearchResponse');
		return {
			results: decodeArray(ResourceSearchResult.decode)(o.data ?? []),
			failedEnvironments: decodeArray(decodeFailure)(o.failedEnvironments ?? [])
		};
	}
} as const;
