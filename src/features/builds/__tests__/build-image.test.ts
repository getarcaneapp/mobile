import { describe, expect, it } from 'vite-plus/test';

import type { ContainerRegistry } from '@/sdk/models/containerRegistry/ContainerRegistry';
import type { PublicSetting } from '@/sdk/models/settings/Settings';

import {
	buildDraft,
	buildDraftError,
	buildSettings,
	imageBuildDedupeKey,
	imageBuildRequest,
	imageBuildTargetName,
	platformsPlaceholder,
	unknownBuildSettings,
	type BuildDraft
} from '../build-image';
import { pushDestination } from '../image-push';

const setting = (key: string, value: string, locked = false): PublicSetting => ({
	key,
	value,
	type: 'text',
	locked
});

const registry = (changes: Partial<ContainerRegistry> = {}): ContainerRegistry => ({
	id: 'ghcr',
	url: 'https://ghcr.io/acme',
	username: 'robot',
	insecure: false,
	enabled: true,
	registryType: 'generic',
	repositoryNames: [],
	createdAt: '',
	updatedAt: '',
	...changes
});

const defaults = [
	setting('buildProvider', 'local'),
	setting('buildDefaultPlatforms', 'linux/arm64, '),
	setting('buildDefaultPull', 'true'),
	setting('buildDefaultNoCache', 'false')
];

describe('build settings', () => {
	it('prefills a build from the saved defaults and allows per-build overrides', () => {
		const settings = buildSettings(defaults);
		expect(buildDraft(settings, {})).toEqual({
			contextDir: '',
			tags: '',
			registryId: '',
			repository: '',
			pushTag: '',
			provider: 'local',
			platforms: 'linux/arm64, ',
			pull: true,
			noCache: false
		});
		const draft = buildDraft(settings, {
			contextDir: ' /builds/test ',
			tags: 'app:latest, app:test',
			pull: false,
			noCache: true
		});
		expect(imageBuildRequest(draft)).toEqual({
			provider: 'local',
			contextDir: '/builds/test',
			tags: ['app:latest', 'app:test'],
			platforms: ['linux/arm64'],
			pull: false,
			noCache: true,
			load: true
		});
	});

	it('builds with BuildKit and no extra options on servers without saved defaults', () => {
		expect(buildSettings([]).options).toEqual({
			provider: 'local',
			platforms: '',
			pull: false,
			noCache: false
		});
		expect(buildSettings([setting('buildProvider', 'depot')]).options.provider).toBe('depot');
	});

	it('lets a build override defaults the server has locked', () => {
		const settings = buildSettings([
			setting('buildProvider', 'depot', true),
			setting('buildDefaultPull', 'false', true)
		]);
		expect(buildDraft(settings, {})).toMatchObject({ provider: 'depot', pull: false });
		expect(buildDraft(settings, { provider: 'local', pull: true })).toMatchObject({
			provider: 'local',
			pull: true
		});
	});

	it('keeps what was typed when the settings arrive later', () => {
		const edits = { contextDir: '/builds/app', platforms: 'linux/arm64' };
		expect(buildDraft(unknownBuildSettings, edits)).toMatchObject({ ...edits, pull: false });
		expect(buildDraft(buildSettings(defaults), edits)).toMatchObject({ ...edits, pull: true });
	});
});

describe('build errors', () => {
	const error = (settings: PublicSetting[], edits: Partial<BuildDraft>) => {
		const loaded = buildSettings(settings);
		const draft = buildDraft(loaded, edits);
		return buildDraftError(draft, loaded, pushDestination(draft, [registry()]));
	};
	const depot = { provider: 'depot', repository: 'app', pushTag: '1.0' };
	const project = setting('depotProjectId', 'id');
	const token = setting('depotToken', 'XXXXXXXXXX');

	it('asks for a tag, which every server requires', () => {
		expect(error([], { tags: ' , ' })).toBe('Enter at least one tag.');
		expect(error([], { tags: 'app:latest' })).toBeUndefined();
	});

	it('allows several platforms with Depot only', () => {
		const platforms = 'linux/amd64, linux/arm64';
		expect(error([], { tags: 'app:latest', platforms })).toContain('one platform');
		expect(error([], { tags: 'app:latest', platforms: 'linux/amd64, ' })).toBeUndefined();
		expect(error([], { ...depot, platforms })).toBeUndefined();
		expect(platformsPlaceholder(buildDraft(unknownBuildSettings, {}))).toBe('linux/amd64');
		expect(platformsPlaceholder(buildDraft(unknownBuildSettings, depot))).toBe(platforms);
	});

	it('stops a Depot build when the server is missing its project ID or token', () => {
		expect(error([project, setting('depotToken', '')], depot)).toContain('project ID');
		expect(error([setting('depotProjectId', ' '), token], depot)).toContain('project ID');
		expect(error([setting('depotConfigured', 'false')], depot)).toContain('project ID');
		expect(
			error([project, setting('depotToken', '')], { provider: 'local', tags: 'app:latest' })
		).toBeUndefined();
	});

	it('lets a Depot build through when it is configured or the server hides the details', () => {
		expect(error([project, token], depot)).toBeUndefined();
		expect(error([setting('depotConfigured', 'true')], depot)).toBeUndefined();
		expect(error([project], depot)).toBeUndefined();
		expect(error([], depot)).toBeUndefined();
	});

	it('asks for the push destination of a Depot build instead of the BuildKit tags', () => {
		expect(error([], { ...depot, pushTag: '' })).toBe('Enter a tag.');
		expect(error([], { ...depot, repository: ' ' })).toBe('Enter a repository.');
		const draft = buildDraft(unknownBuildSettings, { ...depot, tags: 'app:latest' });
		expect(buildDraftError(draft, unknownBuildSettings)).toBe('Select a registry.');
	});
});

describe('build requests', () => {
	const edits = {
		contextDir: ' /builds/app ',
		tags: 'app:latest, app:test',
		repository: ' app ',
		pushTag: ' 1.0 ',
		platforms: 'linux/amd64, linux/arm64'
	};
	const request = (provider: string) => {
		const draft = buildDraft(unknownBuildSettings, { ...edits, provider });
		return imageBuildRequest(draft, pushDestination(draft, [registry()]));
	};

	it('pushes one full reference with Depot and never loads it', () => {
		expect(request('depot')).toEqual({
			provider: 'depot',
			contextDir: '/builds/app',
			tags: ['ghcr.io/acme/app:1.0'],
			platforms: ['linux/amd64', 'linux/arm64'],
			pull: false,
			noCache: false,
			push: true,
			load: false
		});
	});

	it('loads every tag with BuildKit and leaves the push destination out', () => {
		expect(request('local')).toEqual({
			provider: 'local',
			contextDir: '/builds/app',
			tags: ['app:latest', 'app:test'],
			platforms: ['linux/amd64', 'linux/arm64'],
			pull: false,
			noCache: false,
			load: true
		});
	});
});

describe('image build operations', () => {
	it('derives target names and dedupe keys', () => {
		expect(
			imageBuildTargetName({ contextDir: '/builds/my-app/', tags: ['app:latest', 'app:1'] })
		).toBe('app:latest');
		expect(imageBuildTargetName({ contextDir: '/builds/my-app/', tags: [] })).toBe('my-app');
		expect(
			imageBuildDedupeKey('env-1', { contextDir: '/builds/my-app', tags: ['app:latest'] })
		).toBe('image-build:env-1:/builds/my-app:app:latest');
	});
});
