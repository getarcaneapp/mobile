import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type {
	ContainerRegistry,
	CreateContainerRegistry,
	UpdateContainerRegistry
} from '@/sdk/models/containerRegistry/ContainerRegistry';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads } from '../shared/settings-routes';

export type RegistryFormPayload = { registry?: ContainerRegistry; onSuccess: () => Promise<void> };

export type StableStringRow = { id: string; value: string };

let nextRowID = 0;
const makeRow = (value = ''): StableStringRow => ({ id: `row-${nextRowID++}`, value });

const nilIfEmpty = (value: string) => (value === '' ? undefined : value);

export function registryRepositoryNames(
	rows: StableStringRow[],
	supported: boolean
): string[] | undefined {
	if (!supported) return undefined;
	return rows.map((row) => row.value.trim()).filter((value) => value !== '');
}

export type RegistryDraft = {
	url: string;
	username: string;
	token: string;
	description: string;
	enabled: boolean;
	insecure: boolean;
	registryType: string;
	awsAccessKeyId: string;
	awsSecretAccessKey: string;
	awsRegion: string;
	repositoryNameRows: StableStringRow[];
};

export function populate(registry: ContainerRegistry | undefined): RegistryDraft {
	if (!registry) {
		return {
			url: '',
			username: '',
			token: '',
			description: '',
			enabled: true,
			insecure: false,
			registryType: 'generic',
			awsAccessKeyId: '',
			awsSecretAccessKey: '',
			awsRegion: '',
			repositoryNameRows: []
		};
	}
	return {
		url: registry.url,
		username: registry.username,
		token: '',
		description: registry.description ?? '',
		enabled: registry.enabled,
		insecure: registry.insecure,
		registryType: registry.registryType,
		awsAccessKeyId: registry.awsAccessKeyId ?? '',
		awsSecretAccessKey: '',
		awsRegion: registry.awsRegion ?? '',
		repositoryNameRows: registry.repositoryNames.map((name) => makeRow(name))
	};
}

const changed = (value: string, original: string | undefined) =>
	value === (original ?? '') ? undefined : value;

export function registryUpdateBody(
	registry: ContainerRegistry,
	draft: RegistryDraft,
	repositoryNames: string[] | undefined
): UpdateContainerRegistry {
	return {
		url: draft.url,
		username: changed(draft.username, registry.username),
		token: nilIfEmpty(draft.token),
		description: changed(draft.description, registry.description),
		insecure: draft.insecure,
		enabled: draft.enabled,
		registryType: nilIfEmpty(draft.registryType),
		awsAccessKeyId: changed(draft.awsAccessKeyId, registry.awsAccessKeyId),
		awsSecretAccessKey: nilIfEmpty(draft.awsSecretAccessKey),
		awsRegion: changed(draft.awsRegion, registry.awsRegion),
		repositoryNames
	};
}

const arraysEqual = (lhs: string[], rhs: string[]) =>
	lhs.length === rhs.length && lhs.every((value, index) => value === rhs[index]);

async function persistRegistry(
	client: ArcaneClient,
	registry: ContainerRegistry | undefined,
	draft: RegistryDraft,
	supportsPost26: boolean
) {
	const names = registryRepositoryNames(draft.repositoryNameRows, supportsPost26);
	if (registry) {
		await client.registries.update({
			id: registry.id,
			body: registryUpdateBody(registry, draft, names)
		});
	} else {
		const body: CreateContainerRegistry = {
			url: draft.url,
			username: draft.username,
			token: draft.token,
			description: nilIfEmpty(draft.description),
			insecure: draft.insecure,
			enabled: draft.enabled,
			registryType: draft.registryType === '' ? 'custom' : draft.registryType,
			awsAccessKeyId: draft.awsAccessKeyId,
			awsSecretAccessKey: draft.awsSecretAccessKey,
			awsRegion: draft.awsRegion,
			repositoryNames: names
		};
		await client.registries.create({ body });
	}
}

export function useRegistryForm() {
	const { token } = useLocalSearchParams<{ token?: string }>();
	const router = useRouter();
	const [payload] = useState(() => settingsPayloads.get<RegistryFormPayload>(token));
	useEffect(() => () => settingsPayloads.delete(token), [token]);

	const client = useClientManager((s) => s.client);
	const supportsPost26 = useClientManager((s) => s.supportsPost26MobileFeatures);
	const registry = payload?.registry;
	const isEditing = registry !== undefined;

	const [draft, setDraft] = useState<RegistryDraft>(() => populate(registry));
	const [isLoading, setIsLoading] = useState(false);
	const [formError, setFormError] = useFormError();

	const update = (patch: Partial<RegistryDraft>) =>
		setDraft((current) => ({ ...current, ...patch }));
	const updateRows = (transform: (rows: StableStringRow[]) => StableStringRow[]) =>
		setDraft((current) => ({
			...current,
			repositoryNameRows: transform(current.repositoryNameRows)
		}));
	const isAWS = draft.registryType === 'ecr';
	const typeSelection: 'generic' | 'ecr' = isAWS ? 'ecr' : 'generic';

	const repositoryNames = draft.repositoryNameRows
		.map((row) => row.value.trim())
		.filter((value) => value !== '');

	const hasChanges = (() => {
		if (!registry) {
			return (
				draft.url !== '' ||
				draft.username !== '' ||
				draft.token !== '' ||
				draft.description !== '' ||
				!draft.enabled ||
				draft.insecure ||
				typeSelection !== 'generic' ||
				draft.awsAccessKeyId !== '' ||
				draft.awsSecretAccessKey !== '' ||
				draft.awsRegion !== '' ||
				draft.repositoryNameRows.length > 0
			);
		}
		const typeMatch =
			draft.registryType === registry.registryType ||
			(typeSelection === 'generic' &&
				(registry.registryType === 'generic' || registry.registryType === 'custom'));
		return (
			draft.url !== registry.url ||
			draft.username !== registry.username ||
			draft.description !== (registry.description ?? '') ||
			draft.enabled !== registry.enabled ||
			draft.insecure !== registry.insecure ||
			!typeMatch ||
			draft.awsAccessKeyId !== (registry.awsAccessKeyId ?? '') ||
			draft.awsRegion !== (registry.awsRegion ?? '') ||
			draft.token !== '' ||
			draft.awsSecretAccessKey !== '' ||
			(supportsPost26 && !arraysEqual(repositoryNames, registry.repositoryNames))
		);
	})();

	const dismiss = () => {
		if (router.canGoBack()) router.back();
	};

	const revertChanges = () => {
		setDraft(populate(registry));
		setFormError(undefined);
	};

	const saveRegistry = async () => {
		if (!client) return;
		setIsLoading(true);
		setFormError(undefined);
		const successMessage = registry === undefined ? 'Registry created' : 'Registry updated';
		await withCleanup(
			async () => {
				try {
					await persistRegistry(client, registry, draft, supportsPost26);
					showToast(Toasts.success(successMessage));
					if (payload) await payload.onSuccess();
					dismiss();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	};

	return {
		draft,
		update,
		isEditing,
		isAWS,
		typeSelection,
		setType: (value: 'generic' | 'ecr') => update({ registryType: value }),
		supportsPost26,
		hasChanges,
		canSave: draft.url !== '',
		isLoading,
		formError,
		title: isEditing ? 'Edit Registry' : 'Add Registry',
		saveAccessibilityLabel: isEditing ? 'Save' : 'Add',
		addRepositoryRow: () => updateRows((rows) => [...rows, makeRow()]),
		updateRepositoryRow: (id: string, value: string) =>
			updateRows((rows) => rows.map((row) => (row.id === id ? { ...row, value } : row))),
		removeRepositoryRow: (id: string) => updateRows((rows) => rows.filter((row) => row.id !== id)),
		save: () => void saveRegistry(),
		revertChanges,
		cancel: dismiss
	};
}

export type RegistryFormModel = ReturnType<typeof useRegistryForm>;
