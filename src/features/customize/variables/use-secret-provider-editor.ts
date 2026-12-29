import { useEffect, useRef, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { useSettingsNavigation } from '@/features/settings/shared/settings-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type {
	SecretProviderDefinition,
	SecretProviderField,
	SecretProviderInput,
	SecretProviderPreset,
	SecretProviderTestResult
} from '@/sdk/models/variable/SecretProvider';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { useRoutePayload } from '../dynamic-resources/dynamic-resource-routes';
import {
	activeDefinition,
	buildProviderInput,
	credentialIsSaved,
	customDefinitionChoice,
	dropsSavedCredentials,
	fieldErrorKey,
	fieldVisible,
	initialChoice,
	initialDraft,
	providerDraftHasChanges,
	providerUpdateRequest,
	validateDraft,
	type FieldKind,
	type SecretProviderDraft
} from './secret-providers-logic';
import {
	failedSyncMessage,
	providerBatchOptions,
	useSecretProviderPermissions,
	type SecretProviderEditorPayload
} from './use-secret-providers';

type TestState =
	| { kind: 'idle' }
	| { kind: 'running' }
	| { kind: 'failed'; message: string }
	| { kind: 'passed'; result: SecretProviderTestResult };

type DefinitionOutcome =
	| { kind: 'ok'; definition: SecretProviderDefinition }
	| { kind: 'error'; message: string };

async function validateDefinition(client: ArcaneClient, yaml: string): Promise<DefinitionOutcome> {
	try {
		const definition = await client.variables.validateProviderDefinition({ definition: yaml });
		return { kind: 'ok', definition };
	} catch (error) {
		return { kind: 'error', message: friendlyErrorMessage(error) };
	}
}

async function testProvider(
	client: ArcaneClient,
	id: string | undefined,
	request: SecretProviderInput
): Promise<TestState> {
	try {
		const result = await client.variables.testProvider({ id, request });
		if (result.success) return { kind: 'passed', result };
		return { kind: 'failed', message: result.error ?? 'Provider test failed.' };
	} catch (error) {
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

export interface ProviderFieldModel {
	field: SecretProviderField;
	kind: FieldKind;
	id: string;
	value: string;
	placeholder: string;
	error: string | undefined;
	isSaved: boolean;
	isCleared: boolean;
	canClear: boolean;
}

export function useSecretProviderEditor() {
	const nav = useSettingsNavigation();
	const payload = useRoutePayload<SecretProviderEditorPayload>();
	const provider = payload?.provider;
	const environments = payload?.environments ?? [];
	const client = useClientManager((s) => s.client);
	const permissions = useSecretProviderPermissions();

	const [draft, setDraft] = useState<SecretProviderDraft>(() => initialDraft(provider));
	const [presets, setPresets] = useState<SecretProviderPreset[]>([]);
	const [presetsLoading, setPresetsLoading] = useState(true);
	const [presetsError, setPresetsError] = useState<string>();
	const [customDefinition, setCustomDefinition] = useState<SecretProviderDefinition>();
	const [definitionError, setDefinitionError] = useState<string>();
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [test, setTest] = useState<TestState>({ kind: 'idle' });
	const [isSaving, setIsSaving] = useState(false);
	const [formError, setFormError] = useFormError();
	const testRun = useRef(0);

	useEffect(() => {
		if (!client) return;
		let cancelled = false;
		client.variables
			.providerPresets()
			.then((loaded) => {
				if (!cancelled) setPresets(loaded);
			})
			.catch((error: unknown) => {
				if (!cancelled) setPresetsError(friendlyErrorMessage(error));
			})
			.finally(() => {
				if (!cancelled) setPresetsLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [client]);

	const choice = draft.choice || initialChoice(provider, presets);
	const leave = useUnsavedChanges(providerDraftHasChanges({ draft, choice, provider, presets }));
	const definition = activeDefinition({
		choice,
		provider,
		presets,
		customDefinition,
		customYAML: draft.customYAML
	});
	const drops = dropsSavedCredentials({
		provider,
		choice,
		customYAML: draft.customYAML,
		inputs: draft.inputs,
		definition
	});

	const resetTest = () => {
		testRun.current += 1;
		setTest({ kind: 'idle' });
	};

	const patch = (changes: Partial<SecretProviderDraft>) => {
		setDraft((current) => ({ ...current, ...changes }));
		resetTest();
	};

	const setChoice = (value: string) => {
		const previous = presets.find((entry) => entry.definition.id === choice);
		const nextYAML =
			value === customDefinitionChoice && draft.customYAML.trim() === '' && previous
				? previous.source
				: draft.customYAML;
		if (nextYAML !== draft.customYAML) setCustomDefinition(undefined);
		patch({ choice: value, customYAML: nextYAML });
		setErrors({});
		setDefinitionError(undefined);
	};

	const setCustomYAML = (value: string) => {
		setCustomDefinition(undefined);
		setDefinitionError(undefined);
		patch({ customYAML: value });
	};

	const setInput = (key: string, value: string) =>
		patch({ inputs: { ...draft.inputs, [key]: value } });

	const setCredential = (key: string, value: string) =>
		patch({ credentials: { ...draft.credentials, [key]: value } });

	const setCredentialCleared = (key: string, isCleared: boolean) =>
		patch({ clearedCredentials: { ...draft.clearedCredentials, [key]: isCleared } });

	const setEnvironmentSelected = (id: string, isSelected: boolean) => {
		const next = new Set(draft.environmentIDs);
		if (isSelected) next.add(id);
		else next.delete(id);
		patch({ environmentIDs: [...next] });
	};

	const resolveDefinition = async (): Promise<SecretProviderDefinition | undefined> => {
		if (choice === customDefinitionChoice && draft.customYAML.trim() !== '' && !customDefinition) {
			if (!client) return undefined;
			const outcome = await validateDefinition(client, draft.customYAML);
			setDefinitionError(outcome.kind === 'error' ? outcome.message : undefined);
			if (outcome.kind === 'error') return undefined;
			setCustomDefinition(outcome.definition);
			return outcome.definition;
		}
		if (!definition) setDefinitionError('Definition is required.');
		return definition;
	};

	const runTest = async () => {
		if (!client || !permissions.canRefresh) return;
		resetTest();
		const run = testRun.current;
		const resolved = await resolveDefinition();
		if (!resolved || run !== testRun.current) return;
		setTest({ kind: 'running' });
		const next = await testProvider(
			client,
			provider?.id,
			buildProviderInput(draft, choice, resolved)
		);
		if (run === testRun.current) setTest(next);
	};

	const submit = async () => {
		if (!client || !payload) return;
		const resolved = await resolveDefinition();
		if (!resolved) {
			setFormError('The definition needs attention.');
			return;
		}
		const validation = validateDraft({ draft, definition: resolved, provider, drops });
		setErrors(validation);
		const invalidCount = Object.keys(validation).length;
		if (invalidCount > 0) {
			setFormError(
				invalidCount === 1 ? '1 field needs attention.' : `${invalidCount} fields need attention.`
			);
			return;
		}
		const input = buildProviderInput(draft, choice, resolved);
		const response = provider
			? await client.variables.updateProvider({
					id: provider.id,
					request: providerUpdateRequest(provider, input),
					options: providerBatchOptions()
				})
			: await client.variables.createProvider({
					request: input,
					options: providerBatchOptions()
				});
		payload.onSaved(response);
		const failure = failedSyncMessage(response.syncResults);
		showToast(
			failure
				? Toasts.error(failure)
				: response.provider?.lastError
					? Toasts.error(response.provider.lastError)
					: Toasts.success(provider ? 'Provider updated' : 'Provider created')
		);
		leave();
	};

	const save = async () => {
		setIsSaving(true);
		setFormError(undefined);
		await withCleanup(
			() =>
				submit().catch((error: unknown) => {
					setFormError(friendlyErrorMessage(error));
				}),
			() => setIsSaving(false)
		);
	};

	const fieldModel = (field: SecretProviderField, kind: FieldKind): ProviderFieldModel => {
		const isSaved = kind === 'credential' && credentialIsSaved(provider, field);
		const isSet = isSaved && !drops;
		const isCleared = draft.clearedCredentials[field.key] === true;
		const value =
			kind === 'credential'
				? (draft.credentials[field.key] ?? '')
				: (draft.inputs[field.key] ?? '');
		return {
			field,
			kind,
			id: fieldErrorKey(kind, field.key),
			value: kind === 'input' && field.options.length > 0 ? value || field.default || '' : value,
			placeholder: isSet
				? 'Saved, leave blank to keep'
				: (field.placeholder ?? field.default ?? ''),
			error: errors[fieldErrorKey(kind, field.key)],
			isSaved,
			isCleared,
			canClear: isSaved && !field.required
		};
	};

	const visibleFields: ProviderFieldModel[] = definition
		? [
				...definition.inputs
					.filter((field) => fieldVisible(definition, draft.inputs, field))
					.map((field) => fieldModel(field, 'input')),
				...definition.credentials
					.filter((field) => fieldVisible(definition, draft.inputs, field))
					.map((field) => fieldModel(field, 'credential'))
			]
		: [];

	const known = new Set(environments.map((environment) => environment.id));
	const environmentOptions = [
		...environments.map((environment) => ({
			id: environment.id,
			name: environment.name || environment.id
		})),
		...draft.environmentIDs.filter((id) => !known.has(id)).map((id) => ({ id, name: id }))
	].sort((lhs, rhs) => lhs.name.localeCompare(rhs.name, undefined, { sensitivity: 'base' }));

	const choiceOptions = [
		...presets.map((preset) => ({ value: preset.definition.id, label: preset.definition.name })),
		...(provider?.presetId && !presets.some((preset) => preset.definition.id === provider.presetId)
			? [{ value: provider.presetId, label: provider.definition.name || provider.presetId }]
			: []),
		{ value: customDefinitionChoice, label: 'Custom definition' }
	];

	const canSave = provider ? permissions.canUpdate : permissions.canCreate;

	return {
		title: provider ? 'Edit Provider' : 'New Provider',
		isEditing: provider !== undefined,
		draft,
		setName: (value: string) => patch({ name: value }),
		choice,
		choiceOptions,
		setChoice,
		presetsLoading,
		presetsError,
		presetDescription: definition?.description,
		isCustom: choice === customDefinitionChoice,
		customYAMLPlaceholder: provider
			? 'Leave empty to keep the current definition'
			: 'YAML definition',
		setCustomYAML,
		definitionError,
		visibleFields,
		setInput,
		setCredential,
		setCredentialCleared,
		pathRequired: definition?.pathRequired ?? false,
		setPath: (value: string) => patch({ path: value }),
		setKeyPrefix: (value: string) => patch({ keyPrefix: value }),
		setEnabled: (value: boolean) => patch({ enabled: value }),
		setInjectIntoContainers: (value: boolean) => patch({ injectIntoContainers: value }),
		setAllEnvironments: (value: boolean) => patch({ allEnvironments: value }),
		environmentOptions,
		isEnvironmentSelected: (id: string) => draft.environmentIDs.includes(id),
		setEnvironmentSelected,
		errors,
		test,
		canTest: permissions.canRefresh,
		runTest: () => void runTest(),
		canSave: canSave && !isSaving && draft.name.trim() !== '',
		isSaving,
		formError,
		save: () => void save(),
		cancel: nav.back
	};
}

export type SecretProviderEditorModel = ReturnType<typeof useSecretProviderEditor>;
