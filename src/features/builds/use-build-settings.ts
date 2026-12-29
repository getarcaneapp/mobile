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
import { formErrorOr, useFormError } from '@/ui/components/form-error-state';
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

type LoadedSettings = {
	key: string;
	form: BuildSettingsFormState;
	locks: ReadonlySet<string>;
	original?: BuildSettingsFormState;
	manual?: ReturnType<typeof manualBuildDefaults>;
	errorMessage?: string;
};

const emptyForm = buildSettingsState([], false);
const noLocks: ReadonlySet<string> = new Set();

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
	const [loaded, setLoaded] = useState<LoadedSettings>();
	const [isSaving, setIsSaving] = useState(false);
	const [saveError, setSaveError] = useFormError();
	const [reload, setReload] = useState(0);
	const generation = useClientManager((s) => s.clientGeneration);
	const key = `${generation}:${environmentID}:${isV3}:${reload}`;
	const current = loaded?.key === key ? loaded : undefined;
	const form = current?.form ?? emptyForm;
	const locks = current?.locks ?? noLocks;
	const original = current?.original;
	const manual = current?.manual;
	const patch = (change: (state: LoadedSettings) => Partial<LoadedSettings>) =>
		setLoaded((state) => (state?.key === key ? { ...state, ...change(state) } : state));

	useEffect(() => {
		if (!client) return;
		let cancelled = false;
		client.settings.getSettings({ envID: environmentID }).then(
			(dtos) => {
				if (cancelled) return;
				const settings = buildSettingsState(dtos, isV3);
				setLoaded({
					key,
					form: settings,
					original: settings,
					locks: new Set(dtos.filter((item) => item.locked).map((item) => item.key))
				});
			},
			(error: unknown) => {
				if (cancelled) return;
				setLoaded({
					key,
					form: emptyForm,
					locks: noLocks,
					errorMessage: friendlyErrorMessage(error)
				});
			}
		);
		return () => {
			cancelled = true;
		};
	}, [client, environmentID, isV3, key]);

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
			setSaveError(error);
			return;
		}
		setIsSaving(true);
		setSaveError(undefined);
		const failure = await withCleanup(
			() => saveSettings(client, environmentID, body),
			() => setIsSaving(false)
		);
		if (failure !== undefined) {
			setSaveError(failure);
			return;
		}
		patch((state) => ({
			original: savedBuildSettings(form, original),
			form: savedBuildSettings(state.form, original)
		}));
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
		if (started) patch(() => ({ manual: undefined }));
	};

	const locked = (key: keyof BuildSettingsFormState) =>
		!manual && (!original || !canEdit || locks.has(key));
	const update = (changes: Partial<BuildSettingsFormState>) => {
		if (!canEdit || !original || Object.keys(changes).some((name) => locks.has(name))) return;
		patch((state) => ({ form: { ...state.form, ...changes } }));
	};
	const editBuild = (changes: Partial<ReturnType<typeof manualBuildDefaults>>) =>
		patch((state) => ({ manual: state.manual && { ...state.manual, ...changes } }));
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
		startBuild: () => original && patch(() => ({ manual: manualBuildDefaults(original) })),
		cancelBuild: () => patch(() => ({ manual: undefined })),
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
		isLoading: !current,
		isSaving,
		formError: formErrorOr(saveError, current?.errorMessage),
		hasChanges,
		loadSettings: async () => {
			if (isSaving || manual) return;
			setSaveError(undefined);
			setReload((n) => n + 1);
		},
		revertChanges: () => {
			setSaveError(undefined);
			patch((state) => ({ form: state.original ?? state.form }));
		},
		save: () => void save()
	};
}

export type BuildSettingsModel = ReturnType<typeof useBuildSettings>;
