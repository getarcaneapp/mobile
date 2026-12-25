import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { imagesChanged } from '@/features/images/image-actions';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { UpdateSettings } from '@/sdk/models/settings/Settings';
import { Permission } from '@/sdk/models/role/Permission';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useOperationSheet } from '@/stores/operation-sheet';
import { streamOperationEvents, useOperationStore } from '@/stores/operation-store';
import { showToast, Toasts } from '@/ui/toast';

import {
	buildSettingsBody,
	buildSettingsError,
	buildSettingsState,
	manualBuildDedupeKey,
	manualBuildDefaults,
	manualBuildRequest,
	manualBuildTargetName,
	savedBuildSettings,
	type BuildSettingsFormState
} from './build-settings';

async function saveSettings(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	body: UpdateSettings
): Promise<string | undefined> {
	try {
		await client.settings.updateSettings({ envID: environmentID, body });
		return undefined;
	} catch (error) {
		return friendlyErrorMessage(error);
	}
}

export function useBuildEnvironment(environmentID?: EnvironmentID) {
	const { envID } = useLocalSearchParams<{ envID?: string }>();
	const active = useClientManager((s) => s.activeEnvironmentID);
	return environmentID ?? envID ?? active;
}

export function useBuildSettings(environmentID: EnvironmentID) {
	const client = useClientManager((s) => s.client);
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canBuild = usePermission(Permission.Images.build, environmentID);
	const canEdit = usePermission(Permission.EnvironmentSettings.update, environmentID);
	const openOperationSheet = useOperationSheet();
	const [locks, setLocks] = useState<Set<string>>(() => new Set());
	const [form, setForm] = useState(() => buildSettingsState([], false));
	const [original, setOriginal] = useState<BuildSettingsFormState>();
	const [manual, setManual] = useState<ReturnType<typeof manualBuildDefaults>>();
	const [isSaving, setIsSaving] = useState(false);
	const [isLoading, setIsLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [reload, setReload] = useState(0);

	useEffect(() => {
		if (!client) return;
		let cancelled = false;
		setIsLoading(true);
		setOriginal(undefined);
		setManual(undefined);
		setErrorMessage(undefined);
		client.settings.getSettings({ envID: environmentID }).then(
			(dtos) => {
				if (cancelled) return;
				const loaded = buildSettingsState(dtos, isV3);
				setLocks(new Set(dtos.filter((item) => item.locked).map((item) => item.key)));
				setOriginal(loaded);
				setForm(loaded);
				setIsLoading(false);
			},
			(error: unknown) => {
				if (cancelled) return;
				setErrorMessage(friendlyErrorMessage(error));
				setIsLoading(false);
			}
		);
		return () => {
			cancelled = true;
		};
	}, [client, environmentID, isV3, reload]);

	const body = original && buildSettingsBody(form, original);
	const hasChanges = !!body && Object.keys(body).length > 0;
	const save = async () => {
		if (
			!client ||
			!original ||
			!body ||
			isSaving ||
			!hasChanges ||
			!canEdit ||
			Object.keys(body).some((key) => locks.has(key))
		)
			return;
		const error = buildSettingsError(form);
		if (error) {
			setErrorMessage(error);
			return;
		}
		setIsSaving(true);
		setErrorMessage(undefined);
		const failure = await withCleanup(
			() => saveSettings(client, environmentID, body),
			() => setIsSaving(false)
		);
		if (failure !== undefined) {
			setErrorMessage(failure);
			return;
		}
		setOriginal(savedBuildSettings(form, original));
		setForm((current) => savedBuildSettings(current, original));
		showToast(Toasts.success('Build settings saved'));
	};

	const build = () => {
		if (!client || !canBuild || !original || !manual?.contextDir.trim() || isSaving) return;
		if (
			manual.provider === 'depot' &&
			(!original.depotProjectId.trim() || !original.depotToken.trim())
		) {
			showToast(Toasts.error('Configure the Depot project ID and token in Builds first.'));
			return;
		}
		const request = manualBuildRequest(manual);
		const targetName = manualBuildTargetName(request);
		const environmentName =
			useEnvironmentsStore.getState().displayName(environmentID) ??
			useClientManager.getState().activeEnvironmentName;
		const title = `Build ${targetName}`;
		const started = useOperationStore.getState().start({
			kind: 'imageBuild',
			dedupeKey: manualBuildDedupeKey(environmentID, request),
			envID: environmentID,
			targetID: request.contextDir,
			targetName,
			environmentName,
			title,
			reopenLabel: `${title} · ${environmentName}`,
			systemImage: 'hammer.fill',
			initialPhase: 'Building',
			presentation: 'stream',
			presentSheet: openOperationSheet,
			presentImmediately: true,
			run: async (ctx) => {
				const activeClient = useClientManager.getState().client;
				if (!activeClient) throw new Error('Not connected');
				const stream = activeClient
					.withSignal(ctx.signal)
					.images.buildStream({ envID: environmentID, request });
				await streamOperationEvents(stream.withSignal(ctx.signal), ctx, {
					trackBuildSteps: true
				});
			},
			onSuccess: () => {
				imagesChanged(environmentID);
			}
		});
		if (started) setManual(undefined);
	};

	const locked = (key: keyof BuildSettingsFormState) =>
		!manual && (!original || !canEdit || locks.has(key));
	const update = (patch: Partial<BuildSettingsFormState>) => {
		if (!canEdit || !original || Object.keys(patch).some((key) => locks.has(key))) return;
		setErrorMessage(undefined);
		setForm((current) => ({ ...current, ...patch }));
	};
	const editBuild = (patch: Partial<ReturnType<typeof manualBuildDefaults>>) =>
		setManual((current) => current && { ...current, ...patch });
	const showDefaults =
		form.buildDefaultPlatforms !== undefined ||
		form.buildDefaultPull !== undefined ||
		form.buildDefaultNoCache !== undefined;
	return {
		form,
		manual,
		editBuild,
		showDefaults,
		locked,
		canBuild: canBuild && showDefaults && !!original && !hasChanges,
		startBuild: () => original && setManual(manualBuildDefaults(original)),
		cancelBuild: () => setManual(undefined),
		build,
		setBuildProvider: (value: string) =>
			manual ? editBuild({ provider: value }) : update({ buildProvider: value }),
		setBuildTimeout: (value: string) => update({ buildTimeout: value }),
		setBuildsDirectory: (value: string) => update({ buildsDirectory: value }),
		setDepotProjectId: (value: string) => update({ depotProjectId: value }),
		setDepotToken: (value: string) => update({ depotToken: value }),
		setPlatforms: (value: string) =>
			manual ? editBuild({ platforms: value }) : update({ buildDefaultPlatforms: value }),
		setPull: (value: boolean) =>
			manual ? editBuild({ pull: value }) : update({ buildDefaultPull: value }),
		setNoCache: (value: boolean) =>
			manual ? editBuild({ noCache: value }) : update({ buildDefaultNoCache: value }),
		isLoading,
		isSaving,
		errorMessage,
		hasChanges,
		loadSettings: async () => {
			if (!isSaving && !manual) setReload((n) => n + 1);
		},
		revertChanges: () => {
			if (original) setForm(original);
			setErrorMessage(undefined);
		},
		save: () => void save()
	};
}

export type BuildSettingsModel = ReturnType<typeof useBuildSettings>;
