import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { hasPermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { useProjectNavigation } from '@/features/projects/project-routes';
import { collectAllProjects } from '@/features/settings/rbac/rbac-models';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ContainerEditConfig } from '@/sdk/models/container/ContainerEditing';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { containersChanged } from './container-actions';
import {
	draftFromConfig,
	draftsEqual,
	editRequest,
	newContainerRequest,
	emptyDraft,
	newMountDraft,
	newNetworkDraft,
	newPortDraft,
	type ContainerConfigurationDraft,
	type ContainerMountDraft,
	type ContainerNetworkDraft,
	type ContainerPortDraft
} from './container-configuration-draft';
import {
	containerEditBlock,
	containerEditBlockMessage,
	matchOwningProject,
	type OwningProjectLookup
} from './container-edit-block';
import { routePayloads } from './container-routes';

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function submitConfiguration({
	client,
	controller,
	run,
	environmentID,
	containerID,
	draft,
	original,
	onSaved,
	setError,
	setBusy
}: {
	client: ArcaneClient;
	controller: AbortController;
	run: number;
	environmentID: EnvironmentID;
	containerID: string | undefined;
	draft: ContainerConfigurationDraft;
	original: ContainerConfigurationDraft;
	onSaved: (id: string) => void;
	setError: (error: string | undefined) => void;
	setBusy: (busy: boolean) => void;
}) {
	try {
		const scoped = client.withSignal(controller.signal);
		const id =
			containerID !== undefined
				? (
						await scoped.containers.edit({
							envID: environmentID,
							id: containerID,
							body: editRequest(draft, original)
						})
					).id
				: (
						await scoped.containers.create({
							envID: environmentID,
							body: newContainerRequest(draft)
						})
					).id;
		if (controller.signal.aborted || run !== useClientManager.getState().clientGeneration) return;
		containersChanged(environmentID);
		showToast(
			Toasts.success(containerID === undefined ? 'Container created' : 'Container updated')
		);
		onSaved(id);
	} catch (e) {
		if (controller.signal.aborted || isCancellation(e)) return;
		setError(errorText(e));
		showToast(Toasts.error(errorText(e)));
	} finally {
		setBusy(false);
	}
}

async function findOwningProject(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	containerID: string,
	composeProject: string
): Promise<OwningProjectLookup> {
	try {
		const projects = await collectAllProjects(client, environmentID);
		return matchOwningProject(containerID, composeProject, projects);
	} catch (e) {
		return { kind: 'failed', message: friendlyErrorMessage(e) };
	}
}

export function useContainerConfiguration() {
	const router = useRouter();
	const projectNavigation = useProjectNavigation();
	const {
		envID = '0',
		containerID,
		token
	} = useLocalSearchParams<{ envID?: string; containerID?: string; token?: string }>();
	const environmentID = envID;
	const onSaved = routePayloads.usePayload<(id: string) => boolean | void>(token);
	const [draft, setDraft] = useState<ContainerConfigurationDraft>(emptyDraft);
	const [original, setOriginal] = useState<ContainerConfigurationDraft>(emptyDraft);
	const [config, setConfig] = useState<ContainerEditConfig>();
	const [hadClient] = useState(() => useClientManager.getState().client !== undefined);
	const [loading, setLoading] = useState(hadClient && containerID !== undefined);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState(hadClient ? undefined : 'Connect to a server to continue.');
	const [review, setReview] = useState(false);
	const [projectLookup, setProjectLookup] = useState<OwningProjectLookup>({ kind: 'loading' });
	const [projectLookupAttempt, setProjectLookupAttempt] = useState(0);
	const generation = useClientManager((s) => s.clientGeneration);
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	useClientManager((s) => s.accessGeneration);
	const abort = useRef<AbortController | undefined>(undefined);
	const loadedGeneration = useRef(-1);
	const initial = useRef({ generation, activeEnvironmentID });

	const block = config === undefined ? undefined : containerEditBlock(config);
	const blocked = block !== undefined;
	const composeProject = block?.kind === 'project' ? block.composeProject : undefined;
	const configuredID = config?.id;
	const permission = containerID === undefined ? Permission.Containers.create : 'containers:edit';
	const canSubmit = useClientManager(() => hasPermission(permission, environmentID));
	const canBrowseProjects = useClientManager(
		() =>
			hasPermission(Permission.Projects.list, environmentID) &&
			hasPermission(Permission.Projects.read, environmentID)
	);

	const leave = useUnsavedChanges(!draftsEqual(draft, original));

	const dismissIfContextChanged = useEffectEvent(
		(currentGeneration: number, currentEnvironmentID: EnvironmentID) => {
			if (currentGeneration !== initial.current.generation) leave();
			else if (
				currentEnvironmentID !== initial.current.activeEnvironmentID &&
				currentEnvironmentID !== environmentID
			)
				leave();
		}
	);
	useEffect(() => {
		dismissIfContextChanged(generation, activeEnvironmentID);
	}, [generation, activeEnvironmentID]);
	useEffect(() => () => abort.current?.abort(), []);

	useEffect(() => {
		const requestGeneration = useClientManager.getState().clientGeneration;
		loadedGeneration.current = requestGeneration;
		const client = useClientManager.getState().client;
		if (!client || containerID === undefined) return;
		const controller = new AbortController();
		client
			.withSignal(controller.signal)
			.containers.editConfig({ envID: environmentID, id: containerID })
			.then((loaded) => {
				if (requestGeneration !== useClientManager.getState().clientGeneration) return;
				const next = draftFromConfig(loaded);
				setConfig(loaded);
				setDraft(next);
				setOriginal(next);
				setLoading(false);
			})
			.catch((e: unknown) => {
				if (controller.signal.aborted || isCancellation(e)) return;
				setLoading(false);
				if (isArcaneError(e, 'notFound'))
					setError(
						'Container editing is unavailable on this server, or the container no longer exists.'
					);
				else if (isArcaneError(e, 'forbidden'))
					setError('You do not have permission to read this container configuration.');
				else setError(errorText(e));
			});
		return () => controller.abort();
	}, [environmentID, containerID]);

	useEffect(() => {
		const client = useClientManager.getState().client;
		if (!client || configuredID === undefined || composeProject === undefined) return;
		if (!canBrowseProjects) return;
		const controller = new AbortController();
		void findOwningProject(
			client.withSignal(controller.signal),
			environmentID,
			configuredID,
			composeProject
		).then((lookup) => {
			if (!controller.signal.aborted) setProjectLookup(lookup);
		});
		return () => controller.abort();
	}, [environmentID, configuredID, composeProject, canBrowseProjects, projectLookupAttempt]);

	const retryProjectLookup = () => {
		setProjectLookup({ kind: 'loading' });
		setProjectLookupAttempt((attempt) => attempt + 1);
	};

	const save = async () => {
		const client = useClientManager.getState().client;
		if (!client || loadedGeneration.current !== useClientManager.getState().clientGeneration)
			return;
		if (!canSubmit || blocked) return;
		const controller = new AbortController();
		abort.current = controller;
		const run = loadedGeneration.current;
		setBusy(true);
		await submitConfiguration({
			client,
			controller,
			run,
			environmentID,
			containerID,
			draft,
			original,
			onSaved: (id) =>
				leave(() => {
					if (onSaved?.(id) !== true) router.back();
				}),
			setError,
			setBusy
		});
	};

	const confirm = () => {
		if (containerID !== undefined && !review) {
			try {
				editRequest(draft, original);
				setError(undefined);
				setReview(true);
			} catch (e) {
				setError(errorText(e));
			}
		} else {
			void save();
		}
	};

	const update = (patch: Partial<ContainerConfigurationDraft>) =>
		setDraft((current) => ({ ...current, ...patch }));
	const updateItem =
		<K extends 'ports' | 'mounts' | 'networks'>(key: K) =>
		(id: string, patch: Partial<ContainerConfigurationDraft[K][number]>) =>
			setDraft((current) => ({
				...current,
				[key]: (current[key] as { id: string }[]).map((item) =>
					item.id === id ? { ...item, ...patch } : item
				)
			}));
	const removeItem = (key: 'ports' | 'mounts' | 'networks', id: string) =>
		setDraft((current) => ({
			...current,
			[key]: (current[key] as { id: string }[]).filter((item) => item.id !== id)
		}));

	const looksUpProject = composeProject !== undefined && canBrowseProjects;
	const blockAction = !looksUpProject
		? undefined
		: projectLookup.kind === 'found'
			? {
					title: `Open ${composeProject}`,
					onPress: () => projectNavigation.replaceDetail(environmentID, projectLookup.project)
				}
			: projectLookup.kind === 'failed'
				? { title: 'Try Again', onPress: retryProjectLookup }
				: undefined;

	const networkMode = config?.hostConfig.networkMode;
	const preservesNetworkMode =
		networkMode !== undefined &&
		(['host', 'none'].includes(networkMode) || networkMode.startsWith('container:'));

	return {
		isCreate: containerID === undefined,
		title: containerID === undefined ? 'Create Container' : 'Edit Container',
		confirmTitle: containerID === undefined ? 'Create' : review ? 'Recreate' : 'Review',
		cancelTitle: review ? 'Back' : 'Cancel',
		draft,
		config,
		loading,
		busy,
		error,
		review,
		block: block && {
			title: block.kind === 'arcane' ? 'Arcane container' : 'Managed container',
			message: containerEditBlockMessage(block, canBrowseProjects, projectLookup),
			findingProject: looksUpProject && projectLookup.kind === 'loading',
			action: blockAction
		},
		networkMode,
		preservesNetworkMode,
		confirmDisabled:
			loading ||
			busy ||
			blocked ||
			!canSubmit ||
			(containerID !== undefined && draftsEqual(draft, original)),
		update,
		updatePort: updateItem('ports') as (id: string, patch: Partial<ContainerPortDraft>) => void,
		updateMount: updateItem('mounts') as (id: string, patch: Partial<ContainerMountDraft>) => void,
		updateNetwork: updateItem('networks') as (
			id: string,
			patch: Partial<ContainerNetworkDraft>
		) => void,
		addPort: () => update({ ports: [...draft.ports, newPortDraft()] }),
		addMount: () => update({ mounts: [...draft.mounts, newMountDraft()] }),
		addNetwork: () => update({ networks: [...draft.networks, newNetworkDraft()] }),
		removeItem,
		confirm,
		cancel: () => (review ? setReview(false) : router.back())
	};
}

export type ContainerConfigurationModel = ReturnType<typeof useContainerConfiguration>;
