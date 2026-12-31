import type { ImageBuildRequest } from '@/sdk/models/image/ImageBuild';
import type { PublicSetting } from '@/sdk/models/settings/Settings';

import type { PushDestination, PushDraft } from './image-push';

export const buildProviderOptions = [
	{ label: 'BuildKit', value: 'local' },
	{ label: 'Depot', value: 'depot' }
];

export type BuildOptions = {
	provider: string;
	platforms: string;
	pull: boolean;
	noCache: boolean;
};

export type BuildDraft = BuildOptions & PushDraft & { contextDir: string; tags: string };

export type BuildSettings = {
	options: BuildOptions;
	depotConfigured?: boolean;
};

function depotConfigured(values: ReadonlyMap<string, string>): boolean | undefined {
	const reported = values.get('depotConfigured');
	if (reported !== undefined) return reported === 'true';
	const projectID = values.get('depotProjectId');
	const token = values.get('depotToken');
	if (projectID === undefined || token === undefined) return undefined;
	return projectID.trim() !== '' && token.trim() !== '';
}

export function buildSettings(settings: readonly PublicSetting[]): BuildSettings {
	const values = new Map(settings.map(({ key, value }) => [key, value]));
	const options: BuildOptions = {
		provider: values.get('buildProvider') || 'local',
		platforms: values.get('buildDefaultPlatforms') ?? '',
		pull: values.get('buildDefaultPull') === 'true',
		noCache: values.get('buildDefaultNoCache') === 'true'
	};
	return { options, depotConfigured: depotConfigured(values) };
}

export const unknownBuildSettings = buildSettings([]);

export function buildDraft(settings: BuildSettings, edits: Partial<BuildDraft>): BuildDraft {
	return {
		contextDir: '',
		tags: '',
		registryId: '',
		repository: '',
		pushTag: '',
		...settings.options,
		...edits
	};
}

export const isDepotBuild = (draft: BuildDraft) => draft.provider === 'depot';

export const platformsPlaceholder = (draft: BuildDraft) =>
	isDepotBuild(draft) ? 'linux/amd64, linux/arm64' : 'linux/amd64';

const splitList = (text: string) =>
	text
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);

export function buildDraftError(
	draft: BuildDraft,
	settings: BuildSettings,
	destination?: PushDestination
): string | undefined {
	if (!isDepotBuild(draft)) {
		if (splitList(draft.tags).length === 0) return 'Enter at least one tag.';
		if (splitList(draft.platforms).length > 1)
			return 'BuildKit can only build one platform at a time.';
		return undefined;
	}
	if (settings.depotConfigured === false)
		return 'Depot needs a project ID and token on this agent.';
	return destination ? destination.error : 'Select a registry.';
}

export function imageBuildRequest(
	draft: BuildDraft,
	destination?: PushDestination
): ImageBuildRequest {
	const options = {
		provider: draft.provider,
		contextDir: draft.contextDir.trim(),
		platforms: splitList(draft.platforms),
		pull: draft.pull,
		noCache: draft.noCache
	};
	if (!isDepotBuild(draft)) return { ...options, tags: splitList(draft.tags), load: true };
	const reference = destination?.reference;
	return { ...options, tags: reference ? [reference] : [], push: true, load: false };
}

export function imageBuildTargetName(request: ImageBuildRequest): string {
	const firstTag = request.tags?.find((tag) => tag.trim() !== '');
	if (firstTag) return firstTag.trim();
	const parts = request.contextDir.split('/').filter(Boolean);
	return parts[parts.length - 1] ?? request.contextDir;
}

export function imageBuildDedupeKey(environmentID: string, request: ImageBuildRequest): string {
	return `image-build:${environmentID}:${request.contextDir}:${(request.tags ?? []).join(',')}`;
}
