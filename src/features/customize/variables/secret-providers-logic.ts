import { deepEqual } from '@/core/deep-equal';
import { sameEntries } from '@/core/edited-values';
import type {
	SecretProvider,
	SecretProviderDefinition,
	SecretProviderField,
	SecretProviderInput,
	SecretProviderPreset
} from '@/sdk/models/variable/SecretProvider';
import type { GlobalVariable } from '@/sdk/models/variable/Variable';

export const customDefinitionChoice = '__custom';

export type FieldKind = 'input' | 'credential';

export interface SecretProviderDraft {
	name: string;
	choice: string;
	customYAML: string;
	inputs: Record<string, string>;
	credentials: Record<string, string>;
	clearedCredentials: Record<string, boolean>;
	path: string;
	keyPrefix: string;
	enabled: boolean;
	injectIntoContainers: boolean;
	allEnvironments: boolean;
	environmentIDs: string[];
}

export function initialChoice(
	provider: SecretProvider | undefined,
	presets: SecretProviderPreset[]
): string {
	if (provider) return provider.presetId || customDefinitionChoice;
	return presets[0]?.definition.id ?? customDefinitionChoice;
}

export function initialDraft(provider: SecretProvider | undefined): SecretProviderDraft {
	return {
		name: provider?.name ?? '',
		choice: '',
		customYAML: '',
		inputs: { ...provider?.inputs },
		credentials: {},
		clearedCredentials: {},
		path: provider?.path ?? '',
		keyPrefix: provider?.keyPrefix ?? '',
		enabled: provider?.enabled ?? true,
		injectIntoContainers: provider?.injectIntoContainers ?? false,
		allEnvironments: provider
			? provider.allEnvironments || provider.environmentIds.length === 0
			: true,
		environmentIDs: [...(provider?.environmentIds ?? [])]
	};
}

export function providerDraftHasChanges({
	draft,
	choice,
	provider,
	presets
}: {
	draft: SecretProviderDraft;
	choice: string;
	provider: SecretProvider | undefined;
	presets: SecretProviderPreset[];
}): boolean {
	const initial = initialDraft(provider);
	return (
		choice !== initialChoice(provider, presets) ||
		(choice === customDefinitionChoice && draft.customYAML !== initial.customYAML) ||
		draft.name !== initial.name ||
		draft.path !== initial.path ||
		draft.keyPrefix !== initial.keyPrefix ||
		draft.enabled !== initial.enabled ||
		draft.injectIntoContainers !== initial.injectIntoContainers ||
		draft.allEnvironments !== initial.allEnvironments ||
		!sameEntries(draft.inputs, initial.inputs) ||
		!sameEntries(draft.credentials, initial.credentials) ||
		!sameEntries(draft.clearedCredentials, initial.clearedCredentials) ||
		!deepEqual([...draft.environmentIDs].sort(), [...initial.environmentIDs].sort())
	);
}

export function activeDefinition(args: {
	choice: string;
	provider: SecretProvider | undefined;
	presets: SecretProviderPreset[];
	customDefinition: SecretProviderDefinition | undefined;
	customYAML: string;
}): SecretProviderDefinition | undefined {
	const { choice, provider, presets, customDefinition, customYAML } = args;
	if (choice === customDefinitionChoice) {
		if (customDefinition) return customDefinition;
		return provider && !provider.presetId && customYAML.trim() === ''
			? provider.definition
			: undefined;
	}
	const preset = presets.find((entry) => entry.definition.id === choice);
	if (preset) return preset.definition;
	return provider?.presetId === choice ? provider.definition : undefined;
}

export function effectiveInputValue(
	definition: SecretProviderDefinition,
	inputs: Record<string, string>,
	key: string
): string {
	const raw = (inputs[key] ?? '').trim();
	if (raw !== '') return raw;
	return definition.inputs.find((field) => field.key === key)?.default ?? '';
}

export function fieldVisible(
	definition: SecretProviderDefinition,
	inputs: Record<string, string>,
	field: SecretProviderField
): boolean {
	if (!field.when) return true;
	return Object.entries(field.when).every(
		([key, expected]) => effectiveInputValue(definition, inputs, key) === expected
	);
}

function inputChanged(
	provider: SecretProvider,
	inputs: Record<string, string>,
	key: string
): boolean {
	return (inputs[key] ?? '').trim() !== (provider.inputs[key] ?? '');
}

export function dropsSavedCredentials(args: {
	provider: SecretProvider | undefined;
	choice: string;
	customYAML: string;
	inputs: Record<string, string>;
	definition: SecretProviderDefinition | undefined;
}): boolean {
	const { provider, choice, customYAML, inputs, definition } = args;
	if (!provider) return false;
	if (choice !== (provider.presetId || customDefinitionChoice)) return true;
	if (choice === customDefinitionChoice && customYAML.trim() !== '') return true;
	if (inputChanged(provider, inputs, 'baseUrl')) return true;
	return (
		definition?.kind === 'container' &&
		definition.inputs.some((field) => inputChanged(provider, inputs, field.key))
	);
}

export function credentialIsSaved(
	provider: SecretProvider | undefined,
	field: SecretProviderField
): boolean {
	return provider !== undefined && provider.credentialKeys.includes(field.key);
}

export function fieldErrorKey(kind: FieldKind, key: string): string {
	return `${kind}:${key}`;
}

export function validateDraft(args: {
	draft: SecretProviderDraft;
	definition: SecretProviderDefinition;
	provider: SecretProvider | undefined;
	drops: boolean;
}): Record<string, string> {
	const { draft, definition, provider, drops } = args;
	const errors: Record<string, string> = {};
	if (draft.name.trim() === '') errors.name = 'Name is required.';
	if (definition.pathRequired && draft.path.trim() === '') errors.path = 'Path is required.';
	if (!draft.allEnvironments && draft.environmentIDs.length === 0)
		errors.scope = 'Select at least one agent.';
	for (const field of definition.inputs) {
		if (!fieldVisible(definition, draft.inputs, field)) continue;
		if (field.required && effectiveInputValue(definition, draft.inputs, field.key) === '')
			errors[fieldErrorKey('input', field.key)] = `${field.label} is required.`;
	}
	for (const field of definition.credentials) {
		if (!fieldVisible(definition, draft.inputs, field)) continue;
		const empty = (draft.credentials[field.key] ?? '') === '';
		const saved = credentialIsSaved(provider, field);
		const cleared = draft.clearedCredentials[field.key] === true;
		if (field.required && !field.default && !(saved && !drops) && empty) {
			errors[fieldErrorKey('credential', field.key)] = `${field.label} is required.`;
		} else if (drops && saved && empty && !cleared) {
			errors[fieldErrorKey('credential', field.key)] =
				'Enter this value again or clear it. The saved value is not kept when the provider changes.';
		}
	}
	return errors;
}

export function buildProviderInput(
	draft: SecretProviderDraft,
	choice: string,
	definition: SecretProviderDefinition
): Required<Omit<SecretProviderInput, 'refreshInterval'>> {
	const inputs: Record<string, string> = {};
	for (const field of definition.inputs) {
		const value = draft.inputs[field.key]?.trim();
		if (value && fieldVisible(definition, draft.inputs, field)) inputs[field.key] = value;
	}
	const credentials: Record<string, string> = {};
	for (const field of definition.credentials) {
		if (!fieldVisible(definition, draft.inputs, field)) continue;
		const cleared = draft.clearedCredentials[field.key] === true;
		const value = draft.credentials[field.key] ?? '';
		if (cleared) credentials[field.key] = '';
		else if (value !== '') credentials[field.key] = value;
	}
	const isCustom = choice === customDefinitionChoice;
	return {
		name: draft.name.trim(),
		presetId: isCustom ? '' : choice,
		definition: isCustom ? draft.customYAML : '',
		inputs,
		credentials,
		path: draft.path.trim(),
		keyPrefix: draft.keyPrefix.trim(),
		environmentIds: draft.allEnvironments ? [] : [...draft.environmentIDs].sort(),
		allEnvironments: draft.allEnvironments,
		injectIntoContainers: draft.injectIntoContainers,
		enabled: draft.enabled
	};
}

function sameStrings(lhs: string[], rhs: string[]): boolean {
	if (lhs.length !== rhs.length) return false;
	const sortedLeft = [...lhs].sort();
	const sortedRight = [...rhs].sort();
	return sortedLeft.every((value, index) => value === sortedRight[index]);
}

function sameRecord(lhs: Record<string, string>, rhs: Record<string, string>): boolean {
	const keys = new Set([...Object.keys(lhs), ...Object.keys(rhs)]);
	for (const key of keys) if ((lhs[key] ?? '') !== (rhs[key] ?? '')) return false;
	return true;
}

export function providerUpdateRequest(
	provider: SecretProvider,
	input: Required<Omit<SecretProviderInput, 'refreshInterval'>>
): SecretProviderInput {
	const request: SecretProviderInput = {};
	if (input.name !== provider.name) request.name = input.name;
	if (input.presetId !== (provider.presetId ?? '')) request.presetId = input.presetId;
	if (input.definition.trim() !== '') request.definition = input.definition;
	if (!sameRecord(input.inputs, provider.inputs)) request.inputs = input.inputs;
	if (Object.keys(input.credentials).length > 0) request.credentials = input.credentials;
	if (input.path !== (provider.path ?? '')) request.path = input.path;
	if (input.keyPrefix !== (provider.keyPrefix ?? '')) request.keyPrefix = input.keyPrefix;
	if (input.allEnvironments !== provider.allEnvironments)
		request.allEnvironments = input.allEnvironments;
	if (!sameStrings(input.environmentIds, provider.environmentIds))
		request.environmentIds = input.environmentIds;
	if (input.injectIntoContainers !== provider.injectIntoContainers)
		request.injectIntoContainers = input.injectIntoContainers;
	if (input.enabled !== provider.enabled) request.enabled = input.enabled;
	return request;
}

export type SecretRow =
	| { kind: 'variable'; id: string; key: string; variable: GlobalVariable }
	| { kind: 'provider'; id: string; key: string; provider: SecretProvider };

const byKey = (lhs: SecretRow, rhs: SecretRow) =>
	lhs.key.localeCompare(rhs.key, undefined, { sensitivity: 'base' });

export function secretRows(variables: GlobalVariable[], providers: SecretProvider[]): SecretRow[] {
	const rows: SecretRow[] = [];
	for (const variable of variables) {
		if (variable.isSecret)
			rows.push({ kind: 'variable', id: `variable:${variable.id}`, key: variable.key, variable });
	}
	for (const provider of providers) {
		if (!provider.enabled) continue;
		for (const key of provider.lastKeys) {
			rows.push({ kind: 'provider', id: `provider:${provider.id}:${key}`, key, provider });
		}
	}
	return rows.sort(byKey);
}

export function filterSecretRows(
	rows: SecretRow[],
	query: string,
	scopeLabel: (row: SecretRow) => string
): SecretRow[] {
	const needle = query.trim().toLowerCase();
	if (needle === '') return rows;
	return rows.filter((row) => {
		if (row.key.toLowerCase().includes(needle)) return true;
		if (scopeLabel(row).toLowerCase().includes(needle)) return true;
		return row.kind === 'provider' && row.provider.name.toLowerCase().includes(needle);
	});
}

export function providerStatus(provider: SecretProvider): {
	text: string;
	tone: 'error' | 'disabled' | 'ok' | 'pending';
} {
	if (!provider.enabled) return { text: 'Disabled', tone: 'disabled' };
	if (provider.lastError) return { text: provider.lastError, tone: 'error' };
	if (!provider.lastFetchedAt) return { text: 'Not fetched yet', tone: 'pending' };
	const count = provider.lastKeyCount;
	return { text: `${count} ${count === 1 ? 'key' : 'keys'}`, tone: 'ok' };
}

export function testedKeysPreview(keys: string[], limit = 20): string {
	const shown = keys.slice(0, limit).join(', ');
	return keys.length > limit ? `${shown} and ${keys.length - limit} more` : shown;
}
