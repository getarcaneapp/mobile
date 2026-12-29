import type { ImageBuildRequest } from '@/sdk/models/image/ImageBuild';
import type { PublicSetting } from '@/sdk/models/settings/Settings';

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

export type BuildDraft = BuildOptions & { contextDir: string; tags: string };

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
	return { contextDir: '', tags: '', ...settings.options, ...edits };
}

const splitList = (text: string) =>
	text
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);

export function buildDraftError(draft: BuildDraft, settings: BuildSettings): string | undefined {
	if (splitList(draft.tags).length === 0) return 'Enter at least one tag.';
	if (draft.provider === 'depot' && settings.depotConfigured === false)
		return 'Depot needs a project ID and token on this agent.';
	return undefined;
}

export function imageBuildRequest(draft: BuildDraft): ImageBuildRequest {
	return {
		...draft,
		contextDir: draft.contextDir.trim(),
		tags: splitList(draft.tags),
		platforms: splitList(draft.platforms),
		load: true
	};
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
