import { consistsOf, isAsciiAlphanumeric, isDigit, trimSlashes } from '@/core/text';
import type { APIGeneration } from '@/sdk/client/apiGeneration';
import type { ContainerRegistry } from '@/sdk/models/containerRegistry/ContainerRegistry';
import type { FormPickerOption } from '@/ui/components/form-fields.types';

export type PushDraft = { registryId: string; repository: string; pushTag: string };

export type PushDestination = {
	registryId: string;
	registryOptions: FormPickerOption<string>[];
	repository: string;
	repositoryOptions: FormPickerOption<string>[] | undefined;
} & ({ reference: string; error?: undefined } | { reference?: undefined; error: string });

export const noEnabledRegistries = 'No enabled container registries.';

const dockerHub = 'docker.io';
const dockerHubHosts = [dockerHub, 'index.docker.io', 'registry-1.docker.io'];
const maximumTagLength = 128;

export function pushBlocker(access: {
	generation: APIGeneration | undefined;
	hasPushPermission: boolean;
	canListRegistries: boolean;
	registries: readonly ContainerRegistry[] | undefined;
}): string | undefined {
	if (access.generation === 'v3' && !access.hasPushPermission)
		return 'You don’t have permission to push images.';
	if (!access.canListRegistries) return 'You don’t have permission to view container registries.';
	return access.registries?.length === 0 ? noEnabledRegistries : undefined;
}

function splitRegistryURL(url: string): { host: string; namespace: string[] } {
	const trimmed = url.trim();
	const scheme = ['https://', 'http://'].find((prefix) => trimmed.toLowerCase().startsWith(prefix));
	const address = trimSlashes(scheme ? trimmed.slice(scheme.length) : trimmed);
	const [name = '', ...namespace] = address.split('/');
	const host = name.toLowerCase();
	if (host !== '' && !dockerHubHosts.includes(host)) return { host, namespace };
	return { host: dockerHub, namespace: namespace[0] === 'v1' ? namespace.slice(1) : namespace };
}

const isRepositoryCharacter = (character: string) =>
	(character >= 'a' && character <= 'z') || isDigit(character);

const isRepositoryComponent = (component: string) =>
	isRepositoryCharacter(component.charAt(0)) &&
	isRepositoryCharacter(component.charAt(component.length - 1)) &&
	consistsOf(
		component,
		(character) => isRepositoryCharacter(character) || '._-'.includes(character)
	);

const isTag = (tag: string) =>
	tag.length <= maximumTagLength &&
	!'.-'.includes(tag.charAt(0)) &&
	consistsOf(tag, (character) => isAsciiAlphanumeric(character) || '._-'.includes(character));

const pickerOptions = (values: FormPickerOption<string>[], selection: string) =>
	selection === '' ? [{ label: 'Select…', value: '' }, ...values] : values;

function pushReference(
	registry: ContainerRegistry | undefined,
	repository: string,
	tag: string
): { reference: string } | { error: string } {
	if (!registry) return { error: 'Select a registry.' };
	if (repository === '')
		return {
			error: registry.repositoryNames.length ? 'Select a repository.' : 'Enter a repository.'
		};
	const { host, namespace } = splitRegistryURL(registry.url);
	const path = [...namespace, ...repository.split('/')];
	if (!path.every(isRepositoryComponent))
		return { error: `“${path.join('/')}” is not a valid repository name.` };
	if (tag === '') return { error: 'Enter a tag.' };
	if (!isTag(tag)) return { error: `“${tag}” is not a valid tag.` };
	return { reference: `${[host, ...path].join('/')}:${tag}` };
}

export function pushDestination(
	draft: PushDraft,
	registries: readonly ContainerRegistry[]
): PushDestination {
	const registry =
		draft.registryId === '' && registries.length === 1
			? registries[0]
			: registries.find(({ id }) => id === draft.registryId);
	const names = registry?.repositoryNames ?? [];
	const listed = names.includes(draft.repository) ? draft.repository : '';
	const onlyName = names.length === 1 ? names[0] : undefined;
	const repository = names.length === 0 ? draft.repository : (onlyName ?? listed);
	const registryId = registry?.id ?? '';
	return {
		registryId,
		registryOptions: pickerOptions(
			registries.map(({ id, url }) => ({ label: url, value: id })),
			registryId
		),
		repository,
		repositoryOptions: names.length
			? pickerOptions(
					names.map((name) => ({ label: name, value: name })),
					repository
				)
			: undefined,
		...pushReference(registry, repository.trim(), draft.pushTag.trim())
	};
}
