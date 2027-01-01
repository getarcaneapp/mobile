import { environmentSources } from '@/core/networking/environment-sources';
import { containerDisplayName } from '@/features/containers/container-model';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { ItemEnvironment, type EnvironmentFailure } from '@/sdk/pagination/PaginatedResponse';
import { systemColors } from '@/theme/colors';
import { badgePresentation } from '@/ui/components/resource-status';

import {
	widgetListLimit,
	type CustomWidgetConfig,
	type WidgetResourceKind
} from './custom-widgets';

export type ResourceQueryInput = { config: CustomWidgetConfig; environmentIDs: string[] };

export type ResourceQueryRow = {
	key: string;
	kind: WidgetResourceKind;
	resourceID: string;
	environmentID: string;
	name: string;
	status: string;
	tint: string | undefined;
};

export type ResourceQueryResult = { total: number; rows: ResourceQueryRow[] };

type Described = Pick<ResourceQueryRow, 'resourceID' | 'name' | 'status' | 'tint'>;
type Page<T> = {
	data: T[];
	pagination: { totalItems: number };
	failedEnvironments?: EnvironmentFailure[];
};
type DescribedPage = { total: number; rows: { item: unknown; described: Described }[] };

const withStatus = (status: string) => {
	const { displayText, tint } = badgePresentation({ status });
	return { status: displayText, tint };
};

const usage = (inUse: boolean) => ({
	status: inUse ? 'In Use' : 'Unused',
	tint: inUse ? systemColors.green : undefined
});

function describedPage<T>(page: Page<T>, describe: (item: T) => Described): DescribedPage {
	return {
		total: page.pagination.totalItems >= 0 ? page.pagination.totalItems : page.data.length,
		rows: page.data.map((item) => ({ item, described: describe(item) }))
	};
}

async function fetchPage(
	client: ArcaneClient,
	envID: string,
	kind: WidgetResourceKind,
	config: CustomWidgetConfig
): Promise<DescribedPage> {
	const { status, updates, inUse, label } = config.filters ?? {};
	const query = { search: config.search, start: 0, limit: widgetListLimit(config) };
	const isInUse = inUse === undefined ? undefined : inUse === 'true';
	switch (kind) {
		case 'containers':
			return describedPage(
				await client.containers.list({ envID, query, status, updates, label }),
				(container) => ({
					resourceID: container.id,
					name: containerDisplayName(container),
					...withStatus(container.state)
				})
			);
		case 'projects':
			return describedPage(
				await client.projects.list({ envID, query, status, updates, label }),
				(project) => ({
					resourceID: project.id,
					name: project.name,
					...withStatus(project.status)
				})
			);
		case 'images':
			return describedPage(
				await client.images.list({ envID, query, inUse, updates, label }),
				(image) => ({
					resourceID: image.id,
					name: image.repoTags[0] ?? image.id,
					...usage(image.inUse)
				})
			);
		case 'volumes':
			return describedPage(
				await client.volumes.list({ envID, query, inUse: isInUse, label }),
				(volume) => ({ resourceID: volume.name, name: volume.name, ...usage(volume.inUse) })
			);
		case 'networks':
			return describedPage(
				await client.networks.list({ envID, query, inUse: isInUse, label }),
				(network) => ({ resourceID: network.id, name: network.name, ...usage(network.inUse) })
			);
	}
}

export async function loadResourceQuery(
	client: ArcaneClient,
	{ config, environmentIDs }: ResourceQueryInput
): Promise<ResourceQueryResult> {
	const kind = config.resourceKind;
	if (!kind) return { total: 0, rows: [] };
	const sources = await environmentSources(
		client,
		environmentIDs.map((id) => ({ id }))
	);
	const pages = await Promise.allSettled(
		sources.map(async (source) => {
			const { total, rows } = await fetchPage(client, source.key, kind, config);
			const [only, ...others] = source.environments;
			return {
				total,
				rows: rows.flatMap(({ item, described }): ResourceQueryRow[] => {
					const environmentID = others.length === 0 ? only?.id : ItemEnvironment.get(item)?.id;
					if (environmentID === undefined) return [];
					return [
						{ key: `${environmentID}/${described.resourceID}`, kind, environmentID, ...described }
					];
				})
			};
		})
	);
	const loaded = pages.flatMap((page) => (page.status === 'fulfilled' ? [page.value] : []));
	const failure = pages.find((page) => page.status === 'rejected');
	if (loaded.length === 0 && failure) throw failure.reason;
	return {
		total: loaded.reduce((total, page) => total + page.total, 0),
		rows: loaded.flatMap((page) => page.rows).slice(0, widgetListLimit(config))
	};
}
