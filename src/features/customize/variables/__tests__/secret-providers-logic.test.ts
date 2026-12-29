import { describe, expect, it } from 'vite-plus/test';

import {
	SecretProvider,
	type SecretProviderDefinition
} from '@/sdk/models/variable/SecretProvider';
import type { GlobalVariable } from '@/sdk/models/variable/Variable';

import {
	activeDefinition,
	buildProviderInput,
	customDefinitionChoice,
	dropsSavedCredentials,
	fieldVisible,
	filterSecretRows,
	initialChoice,
	initialDraft,
	providerDraftHasChanges,
	providerStatus,
	providerUpdateRequest,
	secretRows,
	testedKeysPreview,
	validateDraft,
	type SecretProviderDraft
} from '../secret-providers-logic';

const vault: SecretProviderDefinition = {
	id: 'vault-kv2',
	name: 'HashiCorp Vault',
	kind: 'http',
	pathRequired: true,
	version: 1,
	inputs: [
		{ key: 'baseUrl', label: 'Base URL', options: [], required: true, multiline: false },
		{
			key: 'authMethod',
			label: 'Auth method',
			default: 'token',
			options: [
				{ value: 'token', label: 'Token' },
				{ value: 'approle', label: 'AppRole' }
			],
			required: false,
			multiline: false
		},
		{
			key: 'roleId',
			label: 'Role ID',
			options: [],
			when: { authMethod: 'approle' },
			required: true,
			multiline: false
		}
	],
	credentials: [
		{
			key: 'token',
			label: 'Token',
			options: [],
			when: { authMethod: 'token' },
			required: true,
			multiline: false
		},
		{ key: 'namespace', label: 'Namespace', options: [], required: false, multiline: false }
	]
};

const provider = SecretProvider.decode({
	id: 'p1',
	name: 'Vault',
	kind: 'http',
	presetId: 'vault-kv2',
	definition: {
		id: 'vault-kv2',
		name: 'HashiCorp Vault',
		kind: 'http',
		inputs: [],
		credentials: []
	},
	inputs: { baseUrl: 'https://vault.example' },
	credentialKeys: ['token', 'namespace'],
	path: 'secret/app',
	environmentIds: [],
	allEnvironments: true,
	injectIntoContainers: false,
	enabled: true,
	lastKeys: ['DB_PASSWORD', 'API_TOKEN'],
	lastKeyCount: 2,
	lastSkippedKeyCount: 0,
	lastFetchedAt: '2026-12-13T10:00:00Z',
	createdAt: '2026-12-01T00:00:00Z'
});

function variable(overrides: Partial<GlobalVariable>): GlobalVariable {
	return {
		id: 'v1',
		key: 'KEY',
		value: '',
		isSecret: false,
		allEnvironments: true,
		environmentIds: [],
		createdAt: '2026-12-01T00:00:00Z',
		...overrides
	};
}

describe('SecretProvider decoding', () => {
	it('decodes provider fields and defaults', () => {
		expect(provider.presetId).toBe('vault-kv2');
		expect(provider.credentialKeys).toEqual(['token', 'namespace']);
		expect(provider.environmentIds).toEqual([]);
		expect(SecretProvider.displayPreset(provider)).toBe('HashiCorp Vault');
	});
});

describe('definition selection', () => {
	it('defaults to the first preset for new providers', () => {
		expect(initialChoice(undefined, [{ source: '', definition: vault }])).toBe('vault-kv2');
		expect(initialChoice(undefined, [])).toBe(customDefinitionChoice);
		expect(initialChoice(provider, [])).toBe('vault-kv2');
	});

	it('falls back to the saved definition for an unknown preset', () => {
		const definition = activeDefinition({
			choice: 'vault-kv2',
			provider,
			presets: [],
			customDefinition: undefined,
			customYAML: ''
		});
		expect(definition?.name).toBe('HashiCorp Vault');
	});

	it('shows conditional fields only when their inputs match', () => {
		const roleField = vault.inputs[2];
		if (!roleField) throw new Error('missing field');
		expect(fieldVisible(vault, {}, roleField)).toBe(false);
		expect(fieldVisible(vault, { authMethod: 'approle' }, roleField)).toBe(true);
	});
});

describe('saved credentials', () => {
	it('keeps credentials while the preset and base URL are unchanged', () => {
		expect(
			dropsSavedCredentials({
				provider,
				choice: 'vault-kv2',
				customYAML: '',
				inputs: { baseUrl: 'https://vault.example' },
				definition: vault
			})
		).toBe(false);
	});

	it('drops credentials when the base URL changes', () => {
		expect(
			dropsSavedCredentials({
				provider,
				choice: 'vault-kv2',
				customYAML: '',
				inputs: { baseUrl: 'https://other.example' },
				definition: vault
			})
		).toBe(true);
	});
});

describe('validateDraft', () => {
	it('requires name, path, visible required inputs and credentials', () => {
		const draft = { ...initialDraft(undefined), name: ' ' };
		const errors = validateDraft({ draft, definition: vault, provider: undefined, drops: false });
		expect(Object.keys(errors).sort()).toEqual([
			'credential:token',
			'input:baseUrl',
			'name',
			'path'
		]);
	});

	it('accepts saved credentials when editing', () => {
		const draft = initialDraft(provider);
		const errors = validateDraft({ draft, definition: vault, provider, drops: false });
		expect(errors).toEqual({});
	});

	it('asks to re-enter saved credentials that would be dropped', () => {
		const draft = { ...initialDraft(provider), inputs: { baseUrl: 'https://other.example' } };
		const errors = validateDraft({ draft, definition: vault, provider, drops: true });
		expect(errors['credential:token']).toBe('Token is required.');
		expect(errors['credential:namespace']).toContain('Enter this value again');
	});

	it('requires at least one agent for scoped providers', () => {
		const draft = { ...initialDraft(provider), allEnvironments: false };
		const errors = validateDraft({ draft, definition: vault, provider, drops: false });
		expect(errors.scope).toBe('Select at least one agent.');
	});
});

describe('providerDraftHasChanges', () => {
	const presets = [{ definition: vault, source: 'id: vault-kv2' }];
	const changed = (patch: Partial<SecretProviderDraft>) => {
		const draft = { ...initialDraft(provider), ...patch };
		const choice = draft.choice || initialChoice(provider, presets);
		return providerDraftHasChanges({ draft, choice, provider, presets });
	};

	it('is clean until something differs from the saved provider', () => {
		expect(changed({})).toBe(false);
		expect(changed({ name: 'Vault 2' })).toBe(true);
		expect(changed({ inputs: { baseUrl: 'https://other.example' } })).toBe(true);
		expect(changed({ credentials: { token: 's.1' } })).toBe(true);
		expect(changed({ clearedCredentials: { namespace: true } })).toBe(true);
		expect(changed({ environmentIDs: ['1'] })).toBe(true);
	});

	it('is clean again after restoring the original values', () => {
		expect(changed({ choice: 'vault-kv2', customYAML: 'id: vault-kv2' })).toBe(false);
		expect(changed({ credentials: { token: '' } })).toBe(false);
		expect(changed({ clearedCredentials: { namespace: false } })).toBe(false);
	});

	it('counts a custom definition as a change', () => {
		expect(changed({ choice: customDefinitionChoice, customYAML: 'id: mine' })).toBe(true);
	});
});

describe('provider requests', () => {
	it('builds a create request with only visible inputs and entered credentials', () => {
		const draft = {
			...initialDraft(undefined),
			name: ' Vault ',
			path: ' secret/app ',
			inputs: { baseUrl: ' https://vault.example ', roleId: 'ignored' },
			credentials: { token: 's3cret', namespace: '' }
		};
		const input = buildProviderInput(draft, 'vault-kv2', vault);
		expect(input.name).toBe('Vault');
		expect(input.path).toBe('secret/app');
		expect(input.inputs).toEqual({ baseUrl: 'https://vault.example' });
		expect(input.credentials).toEqual({ token: 's3cret' });
		expect(input.presetId).toBe('vault-kv2');
		expect(input.definition).toBe('');
	});

	it('sends custom YAML and clears credentials', () => {
		const draft = {
			...initialDraft(provider),
			customYAML: 'id: custom',
			clearedCredentials: { namespace: true }
		};
		const input = buildProviderInput(draft, customDefinitionChoice, vault);
		expect(input.presetId).toBe('');
		expect(input.definition).toBe('id: custom');
		expect(input.credentials).toEqual({ namespace: '' });
	});

	it('sends only changed fields on update', () => {
		const draft = { ...initialDraft(provider), keyPrefix: 'APP_', enabled: false };
		const request = providerUpdateRequest(provider, buildProviderInput(draft, 'vault-kv2', vault));
		expect(request).toEqual({ keyPrefix: 'APP_', enabled: false });
	});
});

describe('secret rows', () => {
	const rows = secretRows(
		[
			variable({ id: 'a', key: 'PLAIN' }),
			variable({ id: 'b', key: 'MANUAL_SECRET', isSecret: true })
		],
		[provider, { ...provider, id: 'p2', name: 'Off', enabled: false, lastKeys: ['HIDDEN'] }]
	);

	it('merges manual secrets with keys from enabled providers', () => {
		expect(rows.map((row) => row.key)).toEqual(['API_TOKEN', 'DB_PASSWORD', 'MANUAL_SECRET']);
		expect(rows.map((row) => row.kind)).toEqual(['provider', 'provider', 'variable']);
	});

	it('filters by key, provider name and scope', () => {
		const scope = () => 'All agents';
		expect(filterSecretRows(rows, 'db', scope).map((row) => row.key)).toEqual(['DB_PASSWORD']);
		expect(filterSecretRows(rows, 'vault', scope)).toHaveLength(2);
		expect(filterSecretRows(rows, 'agents', scope)).toHaveLength(3);
	});
});

describe('provider status', () => {
	it('describes fetch state', () => {
		expect(providerStatus(provider)).toEqual({ text: '2 keys', tone: 'ok' });
		expect(providerStatus({ ...provider, enabled: false }).tone).toBe('disabled');
		expect(providerStatus({ ...provider, lastError: 'denied' })).toEqual({
			text: 'denied',
			tone: 'error'
		});
		expect(providerStatus({ ...provider, lastFetchedAt: undefined }).tone).toBe('pending');
	});

	it('previews tested keys', () => {
		expect(testedKeysPreview(['A', 'B', 'C'], 2)).toBe('A, B and 1 more');
		expect(testedKeysPreview(['A'])).toBe('A');
	});
});
