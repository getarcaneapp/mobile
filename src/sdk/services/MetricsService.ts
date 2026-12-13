import type { EnvironmentID } from '../client/environment';
import { q } from '../client/url';
import type { RESTService } from '../http/RESTService';
import {
	HostMetricsHistory,
	HostTemperatures,
	ResourceMetricsHistory,
	type MetricsHistory,
	type MetricsRange,
	type ResourceMetricPoint
} from '../models/metrics/Metrics';

export class MetricsService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	host(args: { range?: MetricsRange; envID?: EnvironmentID } = {}): Promise<HostMetricsHistory> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'metrics/host'), {
			query: [q('range', args.range ?? '1h')],
			decode: HostMetricsHistory.decode
		});
	}

	container(args: {
		containerId: string;
		range?: MetricsRange;
		envID?: EnvironmentID;
	}): Promise<MetricsHistory<ResourceMetricPoint>> {
		return this.rest.get(
			this.rest.environmentPath(args.envID, `containers/${args.containerId}/metrics`),
			{ query: [q('range', args.range ?? '1h')], decode: ResourceMetricsHistory.decode }
		);
	}

	project(args: {
		projectId: string;
		range?: MetricsRange;
		envID?: EnvironmentID;
	}): Promise<MetricsHistory<ResourceMetricPoint>> {
		return this.rest.get(
			this.rest.environmentPath(args.envID, `projects/${args.projectId}/metrics`),
			{ query: [q('range', args.range ?? '1h')], decode: ResourceMetricsHistory.decode }
		);
	}

	temperatures(args: { envID?: EnvironmentID } = {}): Promise<HostTemperatures> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'system/temperatures'), {
			decode: HostTemperatures.decode
		});
	}
}
