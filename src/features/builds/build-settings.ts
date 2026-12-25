import type { ImageBuildRequest } from '@/sdk/models/image/ImageBuild';
import type { PublicSetting, UpdateSettings } from '@/sdk/models/settings/Settings';

export const buildProviderOptions = [
	{ label: 'BuildKit', value: 'local' },
	{ label: 'Depot', value: 'depot' }
];

export function buildSettingsState(dtos: PublicSetting[], isV3: boolean) {
	const values = new Map(dtos.map(({ key, value }) => [key, value]));
	return {
		buildProvider: values.get('buildProvider') || 'local',
		buildTimeout: values.get('buildTimeout') ?? '1800',
		buildsDirectory: values.get('buildsDirectory') ?? '',
		depotProjectId: values.get('depotProjectId') ?? '',
		depotToken: values.get('depotToken') ?? '',
		buildDefaultPlatforms: isV3 ? values.get('buildDefaultPlatforms') : undefined,
		buildDefaultPull:
			isV3 && values.has('buildDefaultPull')
				? values.get('buildDefaultPull') === 'true'
				: undefined,
		buildDefaultNoCache:
			isV3 && values.has('buildDefaultNoCache')
				? values.get('buildDefaultNoCache') === 'true'
				: undefined
	};
}

export type BuildSettingsFormState = ReturnType<typeof buildSettingsState>;

export function buildSettingsError(form: BuildSettingsFormState) {
	if (form.buildProvider === 'depot' && (!form.depotProjectId.trim() || !form.depotToken.trim()))
		return 'Enter a Depot project ID and token.';
	const timeout = form.buildTimeout.trim();
	if (timeout && (!/^\d+$/.test(timeout) || Number(timeout) < 60 || Number(timeout) > 14400))
		return 'Build Timeout must be between 60 and 14400 seconds.';
	return undefined;
}

export function buildSettingsBody(
	form: BuildSettingsFormState,
	original: BuildSettingsFormState
): UpdateSettings {
	const body: UpdateSettings = {};
	for (const key of Object.keys(original) as (keyof BuildSettingsFormState)[]) {
		if (original[key] === undefined || form[key] === original[key]) continue;
		if (form.buildProvider !== 'depot' && (key === 'depotProjectId' || key === 'depotToken'))
			continue;
		body[key] = String(form[key]).trim();
	}
	return body;
}

export function savedBuildSettings(
	form: BuildSettingsFormState,
	original: BuildSettingsFormState
): BuildSettingsFormState {
	if (form.buildProvider === 'depot') return form;
	return { ...form, depotProjectId: original.depotProjectId, depotToken: original.depotToken };
}

export function manualBuildDefaults(settings: BuildSettingsFormState) {
	return {
		contextDir: '',
		tags: '',
		provider: settings.buildProvider,
		platforms: settings.buildDefaultPlatforms ?? '',
		pull: settings.buildDefaultPull ?? false,
		noCache: settings.buildDefaultNoCache ?? false
	};
}

const splitList = (text: string) =>
	text
		.split(',')
		.map((item) => item.trim())
		.filter(Boolean);

export function manualBuildRequest(
	form: ReturnType<typeof manualBuildDefaults>
): ImageBuildRequest {
	return {
		...form,
		contextDir: form.contextDir.trim(),
		tags: splitList(form.tags),
		platforms: splitList(form.platforms),
		load: true
	};
}

export function manualBuildTargetName(request: ImageBuildRequest): string {
	const firstTag = request.tags?.find((tag) => tag.trim() !== '');
	if (firstTag) return firstTag.trim();
	const normalized = request.contextDir.replace(/\/+$/, '');
	const parts = normalized.split('/').filter(Boolean);
	return parts[parts.length - 1] ?? request.contextDir;
}

export function manualBuildDedupeKey(environmentID: string, request: ImageBuildRequest): string {
	return `image-build:${environmentID}:${request.contextDir}:${(request.tags ?? []).join(',')}`;
}
