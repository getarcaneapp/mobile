import { describe, expect, it } from 'vite-plus/test';
import {
	buildSettingsBody,
	buildSettingsError,
	buildSettingsState,
	manualBuildDedupeKey,
	manualBuildDefaults,
	manualBuildRequest,
	manualBuildTargetName,
	savedBuildSettings
} from '../build-settings';

const defaults = [
	{ key: 'buildDefaultPlatforms', type: 'text', value: 'linux/amd64, linux/arm64, ' },
	{ key: 'buildDefaultPull', type: 'boolean', value: 'true' },
	{ key: 'buildDefaultNoCache', type: 'boolean', value: 'false' }
];

describe('build settings', () => {
	it('only sends changed defaults advertised by the v3 environment', () => {
		const full = buildSettingsState(defaults, true);
		const changes = {
			...full,
			buildDefaultPlatforms: '',
			buildDefaultPull: false,
			buildDefaultNoCache: true
		};
		expect(buildSettingsBody(changes, full)).toEqual({
			buildDefaultPlatforms: '',
			buildDefaultPull: 'false',
			buildDefaultNoCache: 'true'
		});
		expect(buildSettingsBody(changes, buildSettingsState(defaults, false))).toEqual({});
		expect(buildSettingsBody(changes, buildSettingsState(defaults.slice(0, 1), true))).toEqual({
			buildDefaultPlatforms: ''
		});
	});
	it('keeps edits typed while saving and drops Depot fields that were not sent', () => {
		const original = buildSettingsState([], false);
		const typed = { ...original, buildTimeout: '900', depotToken: 'unsent' };
		expect(savedBuildSettings(typed, original)).toEqual({ ...original, buildTimeout: '900' });
		const depot = { ...typed, buildProvider: 'depot' };
		expect(savedBuildSettings(depot, original)).toBe(depot);
	});
	it('requires both Depot fields and never sends them for BuildKit', () => {
		const original = buildSettingsState([], true);
		const depot = {
			...original,
			buildProvider: 'depot',
			depotProjectId: 'id',
			depotToken: 'token'
		};
		expect(buildSettingsError({ ...depot, depotProjectId: ' ' })).toBeTruthy();
		expect(buildSettingsError({ ...depot, depotToken: '' })).toBeTruthy();
		expect(buildSettingsError(depot)).toBeUndefined();
		expect(buildSettingsBody({ ...depot, buildTimeout: '600' }, depot)).toEqual({
			buildTimeout: '600'
		});
		expect(buildSettingsBody(original, depot)).toEqual({ buildProvider: 'local' });
		expect(buildSettingsError(original)).toBeUndefined();
	});
	it('starts manual builds from saved defaults and allows per-build overrides', () => {
		const settings = buildSettingsState(defaults, true);
		const draft = manualBuildDefaults(settings);
		expect(draft).toMatchObject({ provider: 'local', pull: true, noCache: false });
		expect(
			manualBuildRequest({
				...draft,
				contextDir: ' /builds/test ',
				tags: 'app:latest, app:test',
				pull: false,
				noCache: true
			})
		).toEqual({
			provider: 'local',
			contextDir: '/builds/test',
			tags: ['app:latest', 'app:test'],
			platforms: ['linux/amd64', 'linux/arm64'],
			pull: false,
			noCache: true,
			load: true
		});
		expect(manualBuildDefaults(settings)).toEqual(draft);
	});
	it('derives manual build target names and dedupe keys', () => {
		expect(
			manualBuildTargetName({ contextDir: '/builds/my-app/', tags: ['app:latest', 'app:1'] })
		).toBe('app:latest');
		expect(manualBuildTargetName({ contextDir: '/builds/my-app/', tags: [] })).toBe('my-app');
		expect(
			manualBuildDedupeKey('env-1', { contextDir: '/builds/my-app', tags: ['app:latest'] })
		).toBe('image-build:env-1:/builds/my-app:app:latest');
	});
});
