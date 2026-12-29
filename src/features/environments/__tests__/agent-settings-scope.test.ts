import { describe, expect, it, vi } from 'vite-plus/test';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { PublicSetting } from '@/sdk/models/settings/Settings';
import type { SettingFieldDef } from '@/ui/components/settings-form.types';
import {
	scopeOfflineCaption,
	scopePickerOptions,
	createEnvironmentSettingsDraft,
	draftHasChanges,
	isFieldVisible
} from '@/ui/components/settings-form-draft';

const { manager, agents, can } = vi.hoisted(() => ({
	manager: { apiGeneration: 'v3', client: undefined as ArcaneClient | undefined },
	agents: [
		{ id: 'a', name: 'Alpha', status: 'online' },
		{ id: 'b', name: 'Beta', status: 'online' },
		{ id: 'c', name: 'Gamma', status: 'offline' }
	],
	can: vi.fn((_perm: string, _id: string) => true)
}));
vi.mock('@/stores/client-manager', () => ({ useClientManager: { getState: () => manager } }));
vi.mock('@/stores/environments-store', () => ({
	useEnvironmentsStore: { getState: () => ({ enabledEnvironments: () => agents }) },
	environmentDisplayName: (agent: { name: string }) => agent.name
}));
vi.mock('@/stores/dashboard-stream-logic', () => ({
	environmentIsOnline: (agent: { status: string }) => agent.status === 'online'
}));
vi.mock('@/core/auth/permissions', () => ({ hasPermission: can }));
vi.mock('@/core/errors', () => ({ friendlyErrorMessage: (error: Error) => error.message }));
vi.mock('@/core/networking/pagination-loader', () => ({
	PaginationLoader: {},
	mapWithConcurrency: (
		items: unknown[],
		_limit: number,
		run: (item: unknown) => Promise<unknown>
	) => Promise.all(items.map(run))
}));
vi.mock('@/ui/toast', () => ({ showToast: vi.fn(), Toasts: {} }));

const fields: SettingFieldDef[] = ['enabled', 'limit', 'secret', 'locked', 'global', 'legacy'].map(
	(key) => ({
		key,
		label: key,
		type: { kind: key === 'enabled' ? 'boolean' : 'text' },
		hiddenWhenUnsupported: true
	})
);
function setup() {
	manager.apiGeneration = 'v3';
	can.mockReset().mockReturnValue(true);
	const updateSettings = vi.fn(
		async (_args: { envID: string; body: Record<string, string> }) => []
	);
	const getSettings = vi.fn(async ({ envID }: { envID: string }): Promise<PublicSetting[]> => {
		const field = (key: string, value: string): PublicSetting => ({
			key,
			value,
			type: 'string',
			scope: 'environment'
		});
		return [
			field('enabled', String(envID === 'a')),
			field('limit', envID),
			{ ...field('secret', envID), sensitive: true },
			{ ...field('locked', envID), locked: envID === 'b' },
			{ ...field('global', envID), scope: 'manager' },
			...(envID === 'a' ? [field('legacy', '1')] : [])
		];
	});
	const put = vi.fn(async (_path: string, _options: { body: Record<string, string> }) => []);
	const client = {
		settings: { getSettings, updateSettings },
		rest: { put, environmentPath: (id: string, path: string) => `environments/${id}/${path}` }
	} as unknown as ArcaneClient;
	manager.client = client;
	const draft = createEnvironmentSettingsDraft('a', 'Alpha');
	return { client, draft, getSettings, updateSettings, put };
}

describe('all online agent settings', () => {
	it('keeps v2 and manager categories single-agent and preserves pending edits on refresh', async () => {
		const { client, draft, getSettings } = setup();
		await draft.getState().load(client, fields);
		expect(draft.getState().scopeOptions).toEqual([]);
		manager.apiGeneration = 'v2';
		await draft.getState().load(client, fields, true);
		expect(draft.getState().scopeOptions).toEqual([]);
		draft.getState().setValue('limit', '9');
		await draft.getState().load(client, fields, true);
		expect(draft.getState().values.limit).toBe('9');
		expect(getSettings).toHaveBeenCalledTimes(2);
	});
	it('does not present partial results if an agent lacks scope metadata', async () => {
		const { client, draft, getSettings } = setup();
		getSettings.mockResolvedValueOnce([{ key: 'limit', type: 'string', value: '1' }]);
		await draft.getState().load(client, fields, true);
		expect(draft.getState().formError.message).toContain('Alpha');
		expect(draft.getState().hasLoaded).toBe(false);
		expect(await draft.getState().save(client, fields)).toBe(false);
	});
	it('shows mixed values, stages even the primary value and leaves unrelated fields alone', async () => {
		const { client, draft, getSettings, updateSettings } = setup();
		await draft.getState().load(client, fields, true);
		const state = draft.getState();
		expect(getSettings).toHaveBeenCalledTimes(2);
		expect(state.mixed.enabled).toEqual([
			{ label: 'Enabled', value: 'true', agents: ['Alpha'] },
			{ label: 'Disabled', value: 'false', agents: ['Beta'] }
		]);
		expect(fields.slice(0, 1).map((f) => isFieldVisible(f, state.values, state.mixed))).toEqual([
			true
		]);
		expect(state.mixed.secret).toBeUndefined();
		expect(state.mixed.global).toBeUndefined();
		for (const key of ['secret', 'global', 'locked']) state.setValue(key, 'changed');
		expect(draftHasChanges(draft.getState())).toBe(false);
		state.setValue('enabled', 'true');
		expect(updateSettings).not.toHaveBeenCalled();
		expect(draftHasChanges(draft.getState())).toBe(true);
		state.revert();
		expect(draft.getState().values.enabled).toBeUndefined();
		state.setValue('enabled', 'true');
		state.setValue('legacy', '2');
		expect(await state.save(client, fields)).toBe(true);
		expect(updateSettings.mock.calls.map(([args]) => args)).toEqual([
			{ envID: 'a', body: { legacy: '2' } },
			{ envID: 'b', body: { enabled: 'true' } }
		]);
		expect(draft.getState().mixed.enabled).toBeUndefined();
		expect(draft.getState().mixed.limit).toHaveLength(2);
	});
	it('retries only failed writes, never silently widening a pending edit', async () => {
		const { client, draft, updateSettings } = setup();
		await draft.getState().load(client, fields, true);
		const state = draft.getState();
		state.setValue('limit', '3');
		updateSettings.mockRejectedValueOnce(new Error('busy'));
		expect(await state.save(client, fields)).toBe(false);
		expect(draft.getState().formError.message).toContain('Alpha');
		expect(await state.save(client, fields)).toBe(true);
		expect(updateSettings.mock.calls.map(([args]) => args.envID)).toEqual(['a', 'b', 'a']);
	});
	it('blocks a batch when write permission changes before saving', async () => {
		const { client, draft, updateSettings } = setup();
		await draft.getState().load(client, fields, true);
		draft.getState().setValue('limit', '3');
		can.mockImplementation((perm, id) => id !== 'b' || !perm.endsWith(':update'));
		expect(await draft.getState().save(client, fields)).toBe(false);
		expect(updateSettings).not.toHaveBeenCalled();
	});
	it('defaults to All Agents and switches to one agent like the web scope bar', async () => {
		const { client, draft, getSettings, updateSettings, put } = setup();
		await draft.getState().load(client, fields, true);
		const { scopeOptions } = draft.getState();
		expect(draft.getState().scope).toBe('');
		expect(scopePickerOptions(scopeOptions).map((option) => option.label)).toEqual([
			'All Agents',
			'Alpha',
			'Beta'
		]);
		expect(scopeOfflineCaption(scopeOptions)).toBe('1 offline agent not included');
		draft.getState().setScope('c');
		expect(draft.getState().scope).toBe('');
		getSettings.mockClear();
		draft.getState().setScope('b');
		await vi.waitFor(() => expect(draft.getState().hasLoaded).toBe(true));
		expect(getSettings.mock.calls.map(([args]) => args.envID)).toEqual(['b']);
		expect(draft.getState().isMulti).toBe(false);
		expect(draft.getState().values.enabled).toBe('false');
		draft.getState().setValue('limit', '7');
		draft.getState().setScope('');
		expect(draft.getState().scope).toBe('b');
		expect(await draft.getState().save(client, fields)).toBe(true);
		expect(updateSettings).not.toHaveBeenCalled();
		expect(put.mock.calls).toEqual([['environments/b/settings', { body: { limit: '7' } }]]);
	});
});
