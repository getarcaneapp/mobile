import { useEffect, useState } from 'react';
import { createStore, useStore, type StoreApi } from 'zustand';

import {
	agentSettingGroups,
	type AgentSettings,
	type MixedValues
} from '@/features/environments/agent-setting-groups';
import {
	canUpdateSchedules,
	canUpdateSettings,
	saveSettingChanges
} from '@/features/environments/agent-settings-save';
import {
	applySavedValues,
	loadAgentSettings,
	saveAgentSettings,
	settingsScopeOptions,
	type SettingsScopeOption
} from '@/features/environments/agent-settings-scope';
import { isScheduleKey } from '@/features/jobs/job-schedule-keys';
import { subscribeToSchedules, type SavedSchedules } from '@/features/jobs/schedule-updates';
import { parseWholeNumber, trimSlashes } from '@/core/text';
import { useClientManager } from '@/stores/client-manager';
import { friendlyErrorMessage } from '@/core/errors';
import { PaginationLoader } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { PublicSetting, SettingLockReason } from '@/sdk/models/settings/Settings';
import { showToast, Toasts } from '@/ui/toast';

import { nextFormError, noFormError, type FormError } from './form-error-state';
import type { SettingFieldDef } from './settings-form.types';

type SettingsAccess = { settings: boolean; schedules: boolean };

const fullAccess: SettingsAccess = { settings: true, schedules: true };

export type EnvironmentSettingsDraftState = {
	environmentID: EnvironmentID;
	environmentName: string;
	scopeOptions: SettingsScopeOption[];
	scope: string;
	isMulti: boolean;
	mixed: MixedValues;
	singleOnly: Set<string>;
	setScope: (scope: string) => void;
	values: Record<string, string>;
	original: Record<string, string>;
	locks: Record<string, SettingLockReason>;
	access: SettingsAccess;
	hasLoaded: boolean;
	isLoading: boolean;
	isSaving: boolean;
	formError: FormError;
	runningContainers: string[];
	networkNames: string[];

	setValue: (key: string, value: string) => void;
	load: (client: ArcaneClient, fields: SettingFieldDef[], allowScope?: boolean) => Promise<void>;
	revert: () => void;
	applySchedules: (environmentID: EnvironmentID, schedules: SavedSchedules) => void;
	save: (client: ArcaneClient, fields: SettingFieldDef[]) => Promise<boolean>;
};

export type EnvironmentSettingsDraft = StoreApi<EnvironmentSettingsDraftState>;

export function changedValues(
	state: Pick<EnvironmentSettingsDraftState, 'values' | 'original'>
): Record<string, string> {
	const changes: Record<string, string> = {};
	for (const [key, value] of Object.entries(state.values)) {
		if (state.original[key] !== value) changes[key] = value;
	}
	return changes;
}

export const draftHasChanges = (
	state: Pick<EnvironmentSettingsDraftState, 'values' | 'original'>
) => Object.keys(changedValues(state)).length > 0;

export const fieldIsReadOnly = (
	{ access }: Pick<EnvironmentSettingsDraftState, 'access'>,
	key: string
) => !(isScheduleKey(key) ? access.schedules : access.settings);

export function fieldLockCaption(state: EnvironmentSettingsDraftState, key: string) {
	if (state.singleOnly.has(key)) return 'Edit on a single agent.';
	if (state.isMulti && state.locks[key]) return 'Locked on one or more agents.';
	if (key === 'autoUpdate' && state.values.pollingEnabled === 'false' && !state.locks[key])
		return 'Turn on Image Update Watcher first.';
	const caption = settingLockCaption(state.locks[key]);
	if (caption !== undefined) return caption;
	return state.access.settings && fieldIsReadOnly(state, key)
		? 'Requires permission to update jobs'
		: undefined;
}

export function scopePickerOptions(options: SettingsScopeOption[]) {
	return [
		{ label: 'All Agents', value: '' },
		...options
			.filter((option) => !option.offline)
			.map((option) => ({ label: option.name, value: option.id }))
	];
}

export function scopeOfflineCaption(options: SettingsScopeOption[]) {
	const count = options.filter((option) => option.offline).length;
	return count ? `${count} offline ${count === 1 ? 'agent' : 'agents'} not included` : undefined;
}

export function settingLockCaption(reason: SettingLockReason | undefined): string | undefined {
	if (reason === undefined) return undefined;
	return reason === 'readOnly'
		? 'Settings are read-only on this server'
		: 'Set by an environment variable';
}

export function isFieldVisible(
	field: SettingFieldDef,
	values: Record<string, string>,
	mixed?: MixedValues
): boolean {
	if (field.hiddenWhenUnsupported && values[field.key] === undefined && !mixed?.[field.key])
		return false;
	const condition = field.visibleWhen;
	if (!condition) return true;
	return values[condition.key] === condition.value;
}

function validate(fields: SettingFieldDef[], values: Record<string, string>): string | undefined {
	for (const field of fields) {
		if (field.type.kind === 'cron' && values[field.key]?.trim() === '')
			return 'Schedule cannot be empty.';
		if (field.type.kind !== 'number') continue;
		const raw = (values[field.key] ?? '').trim();
		if (raw === '') continue;
		const number = parseWholeNumber(raw);
		if (number === undefined) return `${field.label} must be a whole number.`;
		if (field.minValue !== undefined && number < field.minValue)
			return `${field.label} must be at least ${field.minValue}.`;
		if (field.maxValue !== undefined && number > field.maxValue)
			return `${field.label} must be at most ${field.maxValue}.`;
	}
	return undefined;
}

function withTrimmedSchedules(
	state: Pick<EnvironmentSettingsDraftState, 'values' | 'original'>
): Record<string, string> {
	const values = { ...state.values };
	for (const [key, value] of Object.entries(changedValues(state)))
		if (isScheduleKey(key)) values[key] = value.trim();
	return values;
}

const containerDisplayName = (container: ContainerSummary) => {
	const first = trimSlashes(container.names[0] ?? '');
	return first === '' ? container.id.slice(0, 12) : first;
};

const localizedCompare = (a: string, b: string) =>
	a.localeCompare(b, undefined, { sensitivity: 'base' });

export function createEnvironmentSettingsDraft(
	environmentID: EnvironmentID,
	environmentName: string
): EnvironmentSettingsDraft {
	let loadGeneration = 0;
	let entries: AgentSettings[] = [];
	let loadedClient: ArcaneClient | undefined;
	let loadedFields: SettingFieldDef[] = [];
	let loadedScoped = false;
	let target = environmentID;

	return createStore<EnvironmentSettingsDraftState>((set, get) => {
		const loadContainers = async (client: ArcaneClient, generation: number) => {
			try {
				const list = await PaginationLoader.collect(async (start, limit) => {
					const response = await client.containers.list({
						envID: target,
						query: { start, limit }
					});
					return { items: response.data, pagination: response.pagination };
				});
				if (generation !== loadGeneration) return;
				set({
					runningContainers: list
						.filter((container) => container.state.toLowerCase() === 'running')
						.map(containerDisplayName)
						.sort(localizedCompare)
				});
			} catch {}
		};

		const withError = (message: string | undefined) => nextFormError(get().formError, message);

		const regroup = (
			pending: Record<string, string>,
			patch: Partial<EnvironmentSettingsDraftState> = {}
		) => {
			const grouped = agentSettingGroups(entries, loadedFields);
			set({
				...grouped,
				values: { ...grouped.values, ...pending },
				original: grouped.values,
				...patch
			});
		};

		const loadNetworks = async (client: ArcaneClient, generation: number) => {
			try {
				const networks = await PaginationLoader.collect(
					async (start, limit) => {
						const response = await client.networks.list({
							envID: target,
							query: { start, limit }
						});
						return { items: response.data, pagination: response.pagination };
					},
					{ pageSize: 1_000 }
				);
				if (generation !== loadGeneration) return;
				const builtIn = new Set(['bridge', 'host', 'none']);
				set({
					networkNames: [
						...new Set(
							networks
								.map((network) => network.name)
								.filter((name) => name !== '' && !builtIn.has(name))
						)
					].sort(localizedCompare)
				});
			} catch {
				if (generation !== loadGeneration) return;
				showToast(Toasts.info('Couldn’t load Docker networks. Showing built-in options only.'));
			}
		};

		return {
			environmentID,
			environmentName,
			scopeOptions: [],
			scope: '',
			isMulti: false,
			mixed: {},
			singleOnly: new Set(),
			setScope: (scope) => {
				const state = get();
				if (
					!loadedClient ||
					!loadedScoped ||
					state.isSaving ||
					state.isLoading ||
					draftHasChanges(state) ||
					scope === state.scope ||
					(scope !== '' &&
						!state.scopeOptions.some((option) => option.id === scope && !option.offline))
				)
					return;
				set({ scope, hasLoaded: false });
				void state.load(loadedClient, loadedFields, true);
			},
			values: {},
			original: {},
			locks: {},
			access: fullAccess,
			hasLoaded: false,
			isLoading: false,
			isSaving: false,
			formError: noFormError,
			runningContainers: [],
			networkNames: [],

			setValue: (key, value) => {
				const state = get();
				if (state.isSaving || state.isLoading) return;
				if (fieldIsReadOnly(state, key) || fieldLockCaption(state, key)) return;
				if (entries.length && !loadedFields.some((field) => field.key === key)) return;
				set((state) => ({ values: { ...state.values, [key]: value } }));
			},

			load: async (client, fields, allowScope = false) => {
				if (get().isSaving || (loadedClient === client && draftHasChanges(get()))) return;
				const generation = ++loadGeneration;
				const scopeOptions = allowScope ? settingsScopeOptions() : [];
				if (client !== loadedClient || allowScope !== loadedScoped) {
					entries = [];
					set({
						values: {},
						original: {},
						locks: {},
						access: fullAccess,
						mixed: {},
						isMulti: false,
						scope: '',
						singleOnly: new Set(),
						hasLoaded: false
					});
				}
				loadedClient = client;
				loadedFields = fields;
				loadedScoped = allowScope;
				let scope = get().scope;
				if (scope && !scopeOptions.some((option) => option.id === scope && !option.offline))
					scope = '';
				const multi = scopeOptions.length > 0 && scope === '';
				target = scopeOptions.length > 0 && scope ? scope : environmentID;
				set({ isLoading: true, formError: withError(undefined), scopeOptions, scope });
				try {
					if (multi) {
						const agents = await loadAgentSettings(client, scopeOptions);
						if (generation !== loadGeneration || client !== useClientManager.getState().client)
							return;
						entries = agents;
						regroup({}, { access: fullAccess, hasLoaded: true, isMulti: true });
						return;
					}
					const settings: PublicSetting[] = await client.settings.getSettings({
						envID: target
					});
					if (generation !== loadGeneration) return;
					const loaded: Record<string, string> = {};
					const locks: Record<string, SettingLockReason> = {};
					for (const setting of settings) {
						loaded[setting.key] = setting.value;
						if (setting.locked) locks[setting.key] = setting.lockReason ?? 'env';
					}
					entries = [];
					set({
						values: loaded,
						original: { ...loaded },
						locks,
						access: {
							settings: canUpdateSettings(target),
							schedules: canUpdateSchedules(target)
						},
						hasLoaded: true,
						mixed: {},
						isMulti: false,
						singleOnly: new Set()
					});
				} catch (error) {
					if (generation !== loadGeneration) return;
					set({ formError: withError(friendlyErrorMessage(error)) });
					return;
				} finally {
					if (generation === loadGeneration) set({ isLoading: false });
				}
				if (fields.some((field) => field.type.kind === 'containerMultiSelect'))
					await loadContainers(client, generation);
				if (fields.some((field) => field.type.kind === 'networkSelect'))
					await loadNetworks(client, generation);
			},

			revert: () => {
				if (get().isSaving) return;
				const formError = withError(undefined);
				if (entries.length) regroup({}, { formError });
				else set((state) => ({ values: { ...state.original }, formError }));
			},

			applySchedules: (environmentID, schedules) => {
				const state = get();
				if (!state.hasLoaded) return;
				const pending = changedValues(state);
				if (entries.length) {
					const entry = entries.find((candidate) => candidate.id === environmentID);
					if (!entry) return;
					applySavedValues(entry, schedules);
					regroup(pending);
					return;
				}
				if (environmentID !== target) return;
				const known = Object.fromEntries(
					Object.entries(schedules).filter(([key]) => state.original[key] !== undefined)
				);
				set({
					values: { ...state.values, ...known, ...pending },
					original: { ...state.original, ...known }
				});
			},

			save: async (client, fields) => {
				if (client !== loadedClient || !get().hasLoaded || get().isLoading || get().isSaving)
					return false;
				set((state) => ({ values: withTrimmedSchedules(state) }));
				const changes = changedValues(get());
				const validationError = validate(
					entries.length ? fields.filter((field) => Object.hasOwn(changes, field.key)) : fields,
					get().values
				);
				if (validationError) {
					set({ formError: withError(validationError) });
					return false;
				}
				for (const key of Object.keys(get().locks)) delete changes[key];
				if (Object.keys(changes).length === 0) return true;
				set({ isSaving: true, formError: withError(undefined) });
				try {
					if (entries.length) {
						await saveAgentSettings(client, entries, changes);
						regroup({});
						return true;
					}
					const { saved, error } = await saveSettingChanges(client, target, changes);
					set((state) => ({
						original: { ...state.original, ...saved },
						formError: withError(error)
					}));
					return error === undefined;
				} catch (error) {
					const formError = withError(friendlyErrorMessage(error));
					if (entries.length) regroup(changes, { formError });
					else set({ formError });
					return false;
				} finally {
					set({ isSaving: false });
				}
			}
		};
	});
}

const drafts = new Map<string, EnvironmentSettingsDraft>();
let nextToken = 0;

export function registeredSettingsDraft(
	token: string | undefined
): EnvironmentSettingsDraft | undefined {
	return token ? drafts.get(token) : undefined;
}

function makeSettingsDraftEntry(environmentID: EnvironmentID, environmentName: string) {
	return {
		environmentID,
		draft: createEnvironmentSettingsDraft(environmentID, environmentName),
		token: `d${Date.now().toString(36)}${nextToken++}`
	};
}

export function useEnvironmentSettingsDraft(environmentID: EnvironmentID, environmentName: string) {
	const [entry, setEntry] = useState(() => makeSettingsDraftEntry(environmentID, environmentName));
	let current = entry;
	if (entry.environmentID !== environmentID) {
		current = makeSettingsDraftEntry(environmentID, environmentName);
		setEntry(current);
	}
	const { draft, token } = current;
	useEffect(() => {
		drafts.set(token, draft);
		const unsubscribe = subscribeToSchedules((savedEnvironmentID, schedules) =>
			draft.getState().applySchedules(savedEnvironmentID, schedules)
		);
		return () => {
			unsubscribe();
			drafts.delete(token);
		};
	}, [token, draft]);
	return { draft, token };
}

export function useDraft<T>(
	draft: EnvironmentSettingsDraft,
	selector: (state: EnvironmentSettingsDraftState) => T
): T {
	return useStore(draft, selector);
}
