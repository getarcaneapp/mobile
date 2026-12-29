import { describe, expect, it } from 'vite-plus/test';

import type { PublicSetting } from '@/sdk/models/settings/Settings';

import {
	buildDraft,
	buildDraftError,
	buildSettings,
	imageBuildDedupeKey,
	imageBuildRequest,
	imageBuildTargetName,
	unknownBuildSettings
} from '../build-image';

const setting = (key: string, value: string, locked = false): PublicSetting => ({
	key,
	value,
	type: 'text',
	locked
});

const defaults = [
	setting('buildProvider', 'local'),
	setting('buildDefaultPlatforms', 'linux/amd64, linux/arm64, '),
	setting('buildDefaultPull', 'true'),
	setting('buildDefaultNoCache', 'false')
];

describe('build settings', () => {
	it('prefills a build from the saved defaults and allows per-build overrides', () => {
		const settings = buildSettings(defaults);
		expect(buildDraft(settings, {})).toEqual({
			contextDir: '',
			tags: '',
			provider: 'local',
			platforms: 'linux/amd64, linux/arm64, ',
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
			platforms: ['linux/amd64', 'linux/arm64'],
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
	const error = (settings: PublicSetting[], provider = 'depot', tags = 'app:latest') => {
		const loaded = buildSettings(settings);
		return buildDraftError(buildDraft(loaded, { provider, tags }), loaded);
	};
	const project = setting('depotProjectId', 'id');
	const token = setting('depotToken', 'XXXXXXXXXX');

	it('asks for a tag, which every server requires', () => {
		expect(error([], 'local', ' , ')).toBeTruthy();
		expect(error([], 'local')).toBeUndefined();
	});

	it('stops a Depot build when the server is missing its project ID or token', () => {
		expect(error([project, setting('depotToken', '')])).toBeTruthy();
		expect(error([setting('depotProjectId', ' '), token])).toBeTruthy();
		expect(error([setting('depotConfigured', 'false')])).toBeTruthy();
		expect(error([project, setting('depotToken', '')], 'local')).toBeUndefined();
	});

	it('lets a Depot build through when it is configured or the server hides the details', () => {
		expect(error([project, token])).toBeUndefined();
		expect(error([setting('depotConfigured', 'true')])).toBeUndefined();
		expect(error([project])).toBeUndefined();
		expect(error([])).toBeUndefined();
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
