import { resourcePage } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type {
	ContainerResourceSort,
	ContainerSummary
} from '@/sdk/models/container/ContainerSummary';
import type { ImageSummary } from '@/sdk/models/image/ImageSummary';
import type { NetworkSummary } from '@/sdk/models/network/Network';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import type { Volume } from '@/sdk/models/volume/Volume';
import {
	listCacheKey,
	type EnvironmentFetch,
	type ListCacheKey
} from '@/stores/environment-paged-list';

export const resourceListPageSize = 50;

export type ContainerListQuery = {
	search: string;
	label: string;
	showHidden: boolean;
	sort: ContainerResourceSort | undefined;
};

export const defaultContainerListQuery: ContainerListQuery = {
	search: '',
	label: '',
	showHidden: false,
	sort: undefined
};

export function containersListKey(
	environmentID: EnvironmentID,
	allEnvironments: boolean,
	query: ContainerListQuery = defaultContainerListQuery
): ListCacheKey {
	return listCacheKey('containers', environmentID, allEnvironments, [
		query.search,
		query.label.trim(),
		query.showHidden,
		query.sort
	]);
}

export function containersListFetch(
	client: ArcaneClient,
	query: ContainerListQuery = defaultContainerListQuery
): EnvironmentFetch<ContainerSummary> {
	const label = query.label.trim();
	return async (envID, start, limit) =>
		resourcePage(
			await client.containers.list({
				envID,
				query: {
					search: query.search === '' ? undefined : query.search,
					start,
					limit,
					sortBy: query.sort,
					sortOrder: query.sort === undefined ? undefined : 'desc'
				},
				includeHidden: query.showHidden ? true : undefined,
				label: label === '' ? undefined : label
			})
		);
}

const projectTags = (tagFilter: readonly string[]) =>
	tagFilter.length === 0 ? undefined : [...tagFilter].sort().join(',');

export function projectsListKey(
	environmentID: EnvironmentID,
	allEnvironments: boolean,
	tagFilter: readonly string[] = []
): ListCacheKey {
	return listCacheKey('projects', environmentID, allEnvironments, [projectTags(tagFilter)]);
}

export function projectsListFetch(
	client: ArcaneClient,
	tagFilter: readonly string[] = []
): EnvironmentFetch<ProjectDetails> {
	const tags = projectTags(tagFilter);
	return async (envID, start, limit) =>
		resourcePage(await client.projects.list({ envID, query: { start, limit }, tags }));
}

export function imagesListKey(environmentID: EnvironmentID, allEnvironments: boolean) {
	return listCacheKey('images', environmentID, allEnvironments);
}

export function imagesListFetch(client: ArcaneClient): EnvironmentFetch<ImageSummary> {
	return async (envID, start, limit) =>
		resourcePage(await client.images.list({ envID, query: { start, limit } }));
}

export function volumesListKey(environmentID: EnvironmentID, allEnvironments: boolean) {
	return listCacheKey('volumes', environmentID, allEnvironments);
}

export function volumesListFetch(client: ArcaneClient): EnvironmentFetch<Volume> {
	return async (envID, start, limit) =>
		resourcePage(await client.volumes.list({ envID, query: { start, limit } }));
}

export function networksListKey(environmentID: EnvironmentID, allEnvironments: boolean) {
	return listCacheKey('networks', environmentID, allEnvironments);
}

export function networksListFetch(client: ArcaneClient): EnvironmentFetch<NetworkSummary> {
	return async (envID, start, limit) =>
		resourcePage(await client.networks.list({ envID, query: { start, limit } }));
}
