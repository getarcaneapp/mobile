import { D, type RawObject } from '../base/decoding';
import type { ISODateString } from '../base/date';
import { EnvironmentSyncStatus } from './Variable';

export interface SecretProviderFieldOption {
	value: string;
	label: string;
}

export interface SecretProviderField {
	key: string;
	label: string;
	description?: string;
	placeholder?: string;
	defaultValue?: string;
	options: SecretProviderFieldOption[];
	when?: Record<string, string>;
	required: boolean;
	multiline: boolean;
}

export type SecretProviderKind = 'http' | 'container' | (string & {});

export interface SecretProviderDefinition {
	id: string;
	name: string;
	description?: string;
	kind: SecretProviderKind;
	pathRequired: boolean;
	inputs: SecretProviderField[];
	credentials: SecretProviderField[];
}

export interface SecretProviderPreset {
	source: string;
	definition: SecretProviderDefinition;
}

export interface SecretProvider {
	id: string;
	name: string;
	kind: SecretProviderKind;
	presetID?: string;
	definition: SecretProviderDefinition;
	inputs: Record<string, string>;
	credentialKeys: string[];
	path?: string;
	keyPrefix?: string;
	environmentIDs: string[];
	allEnvironments: boolean;
	injectIntoContainers: boolean;
	enabled: boolean;
	lastError?: string;
	lastKeys: string[];
	lastKeyCount: number;
	lastSkippedKeyCount: number;
	lastFetchedAt?: ISODateString;
	createdAt: ISODateString;
	updatedAt?: ISODateString;
}

export interface SecretProviderInput {
	name?: string;
	presetID?: string;
	definition?: string;
	inputs?: Record<string, string>;
	credentials?: Record<string, string>;
	path?: string;
	keyPrefix?: string;
	environmentIDs?: string[];
	allEnvironments?: boolean;
	injectIntoContainers?: boolean;
	enabled?: boolean;
}

export interface SecretProviderTestResult {
	success: boolean;
	keys: string[];
	keyCount: number;
	skippedKeyCount: number;
	error?: string;
}

export interface SecretProviderMutationResponse {
	provider?: SecretProvider;
	syncResults: EnvironmentSyncStatus[];
}

function stringRecord(o: RawObject, key: string): Record<string, string> | undefined {
	const raw = o[key];
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return undefined;
	const result: Record<string, string> = {};
	for (const [name, value] of Object.entries(raw)) {
		if (typeof value === 'string') result[name] = value;
		else if (typeof value === 'number' || typeof value === 'boolean') result[name] = String(value);
	}
	return result;
}

export const SecretProviderField = {
	decode(this: void, raw: unknown): SecretProviderField {
		const o = D.object(raw, 'SecretProviderField');
		const when = stringRecord(o, 'when');
		return {
			key: D.string(o, 'key'),
			label: D.optString(o, 'label') ?? D.string(o, 'key'),
			description: D.optString(o, 'description') || undefined,
			placeholder: D.optString(o, 'placeholder') || undefined,
			defaultValue: D.optString(o, 'default') || undefined,
			options:
				D.optArray(o, 'options', (item) => {
					const option = D.object(item, 'SecretProviderFieldOption');
					const value = D.string(option, 'value');
					return { value, label: D.optString(option, 'label') || value };
				}) ?? [],
			when: when && Object.keys(when).length > 0 ? when : undefined,
			required: D.optBoolean(o, 'required') ?? false,
			multiline: D.optBoolean(o, 'multiline') ?? false
		};
	}
} as const;

export const SecretProviderDefinition = {
	decode(this: void, raw: unknown): SecretProviderDefinition {
		const o = D.object(raw, 'SecretProviderDefinition');
		return {
			id: D.optString(o, 'id') ?? '',
			name: D.optString(o, 'name') ?? '',
			description: D.optString(o, 'description') || undefined,
			kind: D.optString(o, 'kind') ?? 'http',
			pathRequired: D.optBoolean(o, 'pathRequired') ?? false,
			inputs: D.optArray(o, 'inputs', SecretProviderField.decode) ?? [],
			credentials: D.optArray(o, 'credentials', SecretProviderField.decode) ?? []
		};
	}
} as const;

export const SecretProviderPreset = {
	decode(this: void, raw: unknown): SecretProviderPreset {
		const o = D.object(raw, 'SecretProviderPreset');
		return {
			source: D.optString(o, 'source') ?? '',
			definition: D.nested(o, 'definition', SecretProviderDefinition.decode)
		};
	}
} as const;

export const SecretProvider = {
	displayPreset(this: void, provider: SecretProvider): string {
		return provider.definition.name || provider.presetID || 'Custom definition';
	},

	decode(this: void, raw: unknown): SecretProvider {
		const o = D.object(raw, 'SecretProvider');
		const definition =
			D.optNested(o, 'definition', SecretProviderDefinition.decode) ??
			SecretProviderDefinition.decode({});
		return {
			id: D.string(o, 'id'),
			name: D.optString(o, 'name') ?? '',
			kind: D.optString(o, 'kind') ?? definition.kind,
			presetID: D.optString(o, 'presetId') || undefined,
			definition,
			inputs: stringRecord(o, 'inputs') ?? {},
			credentialKeys: D.optArray(o, 'credentialKeys', D.str) ?? [],
			path: D.optString(o, 'path') || undefined,
			keyPrefix: D.optString(o, 'keyPrefix') || undefined,
			environmentIDs: D.optArray(o, 'environmentIds', D.str) ?? [],
			allEnvironments: D.optBoolean(o, 'allEnvironments') ?? false,
			injectIntoContainers: D.optBoolean(o, 'injectIntoContainers') ?? false,
			enabled: D.optBoolean(o, 'enabled') ?? true,
			lastError: D.optString(o, 'lastError') || undefined,
			lastKeys: D.optArray(o, 'lastKeys', D.str) ?? [],
			lastKeyCount: D.optNumber(o, 'lastKeyCount') ?? 0,
			lastSkippedKeyCount: D.optNumber(o, 'lastSkippedKeyCount') ?? 0,
			lastFetchedAt: D.optString(o, 'lastFetchedAt'),
			createdAt: D.optString(o, 'createdAt') ?? '',
			updatedAt: D.optString(o, 'updatedAt')
		};
	}
} as const;

export const SecretProviderInput = {
	encode(this: void, value: SecretProviderInput): Record<string, unknown> {
		return {
			name: value.name,
			presetId: value.presetID,
			definition: value.definition,
			inputs: value.inputs,
			credentials: value.credentials,
			path: value.path,
			keyPrefix: value.keyPrefix,
			environmentIds: value.environmentIDs,
			allEnvironments: value.allEnvironments,
			injectIntoContainers: value.injectIntoContainers,
			enabled: value.enabled
		};
	}
} as const;

export const SecretProviderTestResult = {
	decode(this: void, raw: unknown): SecretProviderTestResult {
		const o = D.object(raw, 'SecretProviderTestResult');
		const keys = D.optArray(o, 'keys', D.str) ?? [];
		return {
			success: D.optBoolean(o, 'success') ?? false,
			keys,
			keyCount: D.optNumber(o, 'keyCount') ?? keys.length,
			skippedKeyCount: D.optNumber(o, 'skippedKeyCount') ?? 0,
			error: D.optString(o, 'error') || undefined
		};
	}
} as const;

export const SecretProviderMutationResponse = {
	decode(this: void, raw: unknown): SecretProviderMutationResponse {
		if (raw === undefined || raw === null) return { syncResults: [] };
		const o = D.object(raw, 'SecretProviderMutationResponse');
		return {
			provider: D.optNested(o, 'provider', SecretProvider.decode),
			syncResults: D.optArray(o, 'syncResults', EnvironmentSyncStatus.decode) ?? []
		};
	}
} as const;
