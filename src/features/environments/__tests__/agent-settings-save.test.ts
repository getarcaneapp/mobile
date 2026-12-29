import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { isScheduleKey } from '@/features/jobs/job-schedule-keys';
import { subscribeToSchedules } from '@/features/jobs/schedule-updates';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { PublicSetting } from '@/sdk/models/settings/Settings';
import {
	changedValues,
	createEnvironmentSettingsDraft,
	draftHasChanges,
	fieldIsReadOnly,
	fieldLockCaption
} from '@/ui/components/settings-form-draft';
import { categoryFields } from '@/ui/components/settings-form.types';

import { splitSettingChanges } from '../agent-settings-save';
import { automationCategories } from '../environment-settings';

const { manager, agents, denied } = vi.hoisted(() => ({
	manager: { apiGeneration: 'v3', client: undefined as ArcaneClient | undefined },
	agents: [
		{ id: 'a', name: 'Alpha' },
		{ id: 'b', name: 'Beta' }
	],
	denied: new Set<string>()
}));
vi.mock('@/stores/client-manager', () => ({ useClientManager: { getState: () => manager } }));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => ({ enabledEnvironments: () => agents }) },
	environmentDisplayName: (agent: { name: string }) => agent.name
}));
vi.mock('@/stores/dashboard-stream-logic', () => ({ environmentIsOnline: () => true }));
vi.mock('@/core/auth/permissions', () => ({
	hasPermission: (permission: string, id: string) =>
		!denied.has(permission) && !denied.has(`${id}:${permission}`)
}));
vi.mock('@/core/errors', () => ({ friendlyErrorMessage: (error: Error) => error.message }));
vi.mock('@/core/networking/pagination-loader', () => ({
	PaginationLoader: { collect: async () => [] },
	mapWithConcurrency: (
		items: unknown[],
		_limit: number,
		run: (item: unknown) => Promise<unknown>
	) => Promise.all(items.map(run))
}));
vi.mock('@/ui/toast', () => ({ showToast: vi.fn(), Toasts: {} }));

const updateJobs = 'jobs:manage';
const updateSettingsPermission = 'environment-settings:update';
const category = automationCategories.find((item) => item.id === 'autoUpdate');
const fields = category ? categoryFields(category) : [];

type Body = { envID: string; body: Record<string, string> };

function setup({ locked = false }: { locked?: boolean } = {}) {
	const server: Record<string, Record<string, string>> = {
		a: { autoUpdate: 'false', autoUpdateInterval: '0 0 * * *', autoUpdateDelay: '0' },
		b: { autoUpdate: 'false', autoUpdateInterval: '0 0 * * *', autoUpdateDelay: '0' }
	};
	const write = async ({ envID, body }: Body) => Object.assign(server[envID] ?? {}, body);
	const updateSettings = vi.fn(write);
	const updateSchedules = vi.fn(write);
	const getSettings = vi.fn(async ({ envID }: { envID: string }) =>
		Object.entries(server[envID] ?? {}).map(([key, value]): PublicSetting => ({
			key,
			value,
			type: 'string',
			scope: 'environment',
			locked: locked && key === 'autoUpdateInterval'
		}))
	);
	const client = {
		settings: { getSettings, updateSettings },
		jobs: { updateSchedules }
	} as unknown as ArcaneClient;
	manager.client = client;
	return { client, server, updateSettings, updateSchedules };
}

async function load(client: ArcaneClient, scope: 'single' | 'all' = 'single') {
	const draft = createEnvironmentSettingsDraft('a', 'Alpha');
	await draft.getState().load(client, fields, scope === 'all');
	return draft;
}

function edit(draft: Awaited<ReturnType<typeof load>>) {
	draft.getState().setValue('autoUpdateInterval', '0 2 * * *');
	draft.getState().setValue('autoUpdateDelay', '24');
}

const sent = (mock: { mock: { calls: Body[][] } }) =>
	mock.mock.calls.map(([args]) => [args?.envID, args?.body]);

beforeEach(() => {
	manager.apiGeneration = 'v3';
	denied.clear();
});

describe('splitting setting changes', () => {
	it('treats every automation schedule as a job schedule', () => {
		const cron = automationCategories
			.flatMap(categoryFields)
			.filter((field) => field.type.kind === 'cron')
			.map((field) => field.key);
		expect(cron).toHaveLength(6);
		expect(cron.every(isScheduleKey)).toBe(true);
	});

	it('goes by key, leaving other cron settings in settings', () => {
		for (const generation of ['v3', 'legacy']) {
			manager.apiGeneration = generation;
			expect(
				splitSettingChanges('a', {
					pollingInterval: '0 * * * *',
					ldapSyncInterval: '0 1 * * *',
					providerRefreshInterval: '0 3 * * *',
					autoUpdate: 'true'
				})
			).toEqual({
				schedules: { pollingInterval: '0 * * * *' },
				settings: {
					ldapSyncInterval: '0 1 * * *',
					providerRefreshInterval: '0 3 * * *',
					autoUpdate: 'true'
				}
			});
		}
	});

	it('keeps schedules in settings only for v2 users who cannot update jobs', () => {
		const changes = { autoUpdate: 'true', autoUpdateInterval: '0 0 2 * * *' };
		denied.add(updateJobs);
		manager.apiGeneration = 'legacy';
		expect(splitSettingChanges('a', changes)).toEqual({ schedules: {}, settings: changes });
		manager.apiGeneration = 'v3';
		expect(splitSettingChanges('a', changes)).toEqual({
			schedules: { autoUpdateInterval: '0 0 2 * * *' },
			settings: { autoUpdate: 'true' }
		});
	});
});

describe('saving one agent', () => {
	it.each(['v3', 'legacy'])('sends each part to its own endpoint on %s', async (generation) => {
		manager.apiGeneration = generation;
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSettings)).toEqual([['a', { autoUpdateDelay: '24' }]]);
		expect(sent(updateSchedules)).toEqual([['a', { autoUpdateInterval: '0 2 * * *' }]]);
		expect(draftHasChanges(draft.getState())).toBe(false);
	});

	it('sends a single request when only one part changed', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		draft.getState().setValue('autoUpdateInterval', ' 0 2 * * * ');
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSchedules)).toEqual([['a', { autoUpdateInterval: '0 2 * * *' }]]);
		expect(draft.getState().values.autoUpdateInterval).toBe('0 2 * * *');
		draft.getState().setValue('autoUpdateDelay', '24');
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSettings)).toEqual([['a', { autoUpdateDelay: '24' }]]);
		expect(updateSchedules).toHaveBeenCalledTimes(1);
	});

	it('keeps only the schedule pending when it fails, then retries just that', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		updateSchedules.mockRejectedValueOnce(new Error('Bad cron'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toBe(
			'Settings saved, but not the schedule: Bad cron'
		);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateInterval: '0 2 * * *' });
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSettings).toHaveBeenCalledTimes(1);
		expect(updateSchedules).toHaveBeenCalledTimes(2);
		expect(draft.getState().formError.message).toBeUndefined();
		expect(draftHasChanges(draft.getState())).toBe(false);
	});

	it('keeps only the settings pending when they fail, then retries just those', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		updateSettings.mockRejectedValueOnce(new Error('Busy'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toBe(
			'Schedule saved, but not the other settings: Busy'
		);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateDelay: '24' });
		draft.getState().revert();
		expect(draft.getState().values.autoUpdateInterval).toBe('0 2 * * *');
		draft.getState().setValue('autoUpdateDelay', '24');
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSettings).toHaveBeenCalledTimes(2);
		expect(updateSchedules).toHaveBeenCalledTimes(1);
	});

	it('keeps everything pending when both fail', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		updateSettings.mockRejectedValueOnce(new Error('Offline'));
		updateSchedules.mockRejectedValueOnce(new Error('Offline'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toBe('Offline');
		expect(Object.keys(changedValues(draft.getState()))).toHaveLength(2);
	});

	it('never edits or sends a locked schedule', async () => {
		const { client, updateSchedules } = setup({ locked: true });
		const draft = await load(client);
		edit(draft);
		expect(fieldLockCaption(draft.getState(), 'autoUpdateInterval')).toBe(
			'Set by an environment variable'
		);
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSchedules).not.toHaveBeenCalled();
	});
});

describe('saving with one permission', () => {
	it('locks the schedule on v3 without permission to update jobs', async () => {
		denied.add(updateJobs);
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateDelay: '24' });
		expect(fieldLockCaption(draft.getState(), 'autoUpdateInterval')).toBe(
			'Requires permission to update jobs'
		);
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSettings).toHaveBeenCalledTimes(1);
		expect(updateSchedules).not.toHaveBeenCalled();
	});

	it('saves the schedule through settings on v2 without permission to update jobs', async () => {
		manager.apiGeneration = 'legacy';
		denied.add(updateJobs);
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSettings)).toEqual([
			['a', { autoUpdateInterval: '0 2 * * *', autoUpdateDelay: '24' }]
		]);
		expect(updateSchedules).not.toHaveBeenCalled();
	});

	it.each(['v3', 'legacy'])('leaves only the schedule editable on %s', async (generation) => {
		manager.apiGeneration = generation;
		denied.add(updateSettingsPermission);
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		expect(fieldIsReadOnly(draft.getState(), 'autoUpdateDelay')).toBe(true);
		expect(fieldIsReadOnly(draft.getState(), 'autoUpdateInterval')).toBe(false);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateInterval: '0 2 * * *' });
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSettings).not.toHaveBeenCalled();
		expect(updateSchedules).toHaveBeenCalledTimes(1);
	});

	it('explains a permission lost while editing and saves the rest', async () => {
		const { client, updateSchedules } = setup();
		const draft = await load(client);
		edit(draft);
		denied.add(updateJobs);
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toBe(
			"Settings saved, but not the schedule: You don't have permission to update jobs on this agent."
		);
		expect(updateSchedules).not.toHaveBeenCalled();
		expect(changedValues(draft.getState())).toEqual({ autoUpdateInterval: '0 2 * * *' });
	});
});

describe('saving every agent', () => {
	it('splits each agent and retries only the part that failed', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client, 'all');
		edit(draft);
		updateSchedules.mockRejectedValueOnce(new Error('Busy'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toBe(
			'Could not save: Alpha. Retry to finish saving.'
		);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateInterval: '0 2 * * *' });
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSettings).map(([id]) => id)).toEqual(['a', 'b']);
		expect(sent(updateSchedules).map(([id]) => id)).toEqual(['a', 'b', 'a']);
		expect(draftHasChanges(draft.getState())).toBe(false);
		expect(draft.getState().values.autoUpdateInterval).toBe('0 2 * * *');
	});

	it('keeps only settings pending when they fail on one agent', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client, 'all');
		edit(draft);
		updateSettings.mockRejectedValueOnce(new Error('Busy'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateDelay: '24' });
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(sent(updateSettings).map(([id]) => id)).toEqual(['a', 'b', 'a']);
		expect(updateSchedules).toHaveBeenCalledTimes(2);
	});

	it('locks only the part an agent does not permit', async () => {
		denied.add(`b:${updateJobs}`);
		const { client, updateSchedules } = setup();
		const draft = await load(client, 'all');
		edit(draft);
		expect(fieldLockCaption(draft.getState(), 'autoUpdateInterval')).toBe(
			'Locked on one or more agents.'
		);
		expect(changedValues(draft.getState())).toEqual({ autoUpdateDelay: '24' });
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSchedules).not.toHaveBeenCalled();
	});

	it('sends nothing when permission to update jobs is lost before saving', async () => {
		const { client, updateSettings, updateSchedules } = setup();
		const draft = await load(client, 'all');
		edit(draft);
		denied.add(`b:${updateJobs}`);
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toContain('read-only');
		expect(updateSettings).not.toHaveBeenCalled();
		expect(updateSchedules).not.toHaveBeenCalled();
	});
});

describe('keeping Jobs and Automations in step', () => {
	it('announces only schedules that were saved', async () => {
		const { client, updateSchedules } = setup();
		const announced = vi.fn();
		const unsubscribe = subscribeToSchedules(announced);
		const draft = await load(client);
		edit(draft);
		updateSchedules.mockRejectedValueOnce(new Error('Busy'));
		await draft.getState().save(client, fields);
		expect(announced).not.toHaveBeenCalled();
		await draft.getState().save(client, fields);
		expect(announced.mock.calls).toEqual([['a', { autoUpdateInterval: '0 2 * * *' }]]);
		unsubscribe();
	});

	it('stays quiet when the server changed during the save', async () => {
		const { client, updateSchedules } = setup();
		const announced = vi.fn();
		const unsubscribe = subscribeToSchedules(announced);
		const draft = await load(client);
		edit(draft);
		updateSchedules.mockImplementationOnce(async () => {
			manager.client = undefined;
			return {};
		});
		await draft.getState().save(client, fields);
		expect(announced).not.toHaveBeenCalled();
		unsubscribe();
	});

	it('shows a schedule saved in Jobs without dropping unsaved edits', async () => {
		const { client } = setup();
		const draft = await load(client);
		draft.getState().setValue('autoUpdateDelay', '24');
		draft.getState().applySchedules('b', { autoUpdateInterval: '0 5 * * *' });
		expect(draft.getState().values.autoUpdateInterval).toBe('0 0 * * *');
		draft.getState().applySchedules('a', { autoUpdateInterval: '0 5 * * *', unknown: 'x' });
		expect(draft.getState().values.autoUpdateInterval).toBe('0 5 * * *');
		expect(draft.getState().values.unknown).toBeUndefined();
		expect(changedValues(draft.getState())).toEqual({ autoUpdateDelay: '24' });
		draft.getState().setValue('autoUpdateInterval', '0 6 * * *');
		draft.getState().applySchedules('a', { autoUpdateInterval: '0 7 * * *' });
		expect(draft.getState().values.autoUpdateInterval).toBe('0 6 * * *');
		draft.getState().revert();
		expect(draft.getState().values.autoUpdateInterval).toBe('0 7 * * *');
	});

	it('shows a schedule saved for one of all agents as mixed', async () => {
		const { client } = setup();
		const draft = await load(client, 'all');
		draft.getState().applySchedules('b', { autoUpdateInterval: '0 5 * * *' });
		expect(draft.getState().mixed.autoUpdateInterval).toHaveLength(2);
		expect(draftHasChanges(draft.getState())).toBe(false);
	});
});
