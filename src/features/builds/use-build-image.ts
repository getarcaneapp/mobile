import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { imagesChanged } from '@/features/images/image-actions';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { useOperationSheet } from '@/stores/operation-sheet';
import { streamOperationEvents, useOperationStore } from '@/stores/operation-store';
import { formErrorOr, noFormError, useFormError } from '@/ui/components/form-error-state';

import {
	buildDraft,
	buildDraftError,
	buildSettings,
	imageBuildDedupeKey,
	imageBuildRequest,
	imageBuildTargetName,
	isDepotBuild,
	unknownBuildSettings,
	type BuildDraft,
	type BuildSettings
} from './build-image';
import { useImagePush } from './use-image-push';

type LoadedSettings = { attempt: number; settings?: BuildSettings; errorMessage?: string };

export function useBuildEnvironment() {
	const { envID } = useLocalSearchParams<{ envID?: string }>();
	const active = useClientManager((s) => s.activeEnvironmentID);
	const generation = useClientManager((s) => s.clientGeneration);
	const environmentID = envID ?? active;
	return { key: `${generation}:${environmentID}`, environmentID };
}

export function useBuildImage(environmentID: EnvironmentID) {
	const client = useClientManager((s) => s.client);
	const hasBuildPermission = usePermission(Permission.Images.build, environmentID);
	const canReadSettings = usePermission(Permission.EnvironmentSettings.read, environmentID);
	const openOperationSheet = useOperationSheet();
	const [loaded, setLoaded] = useState<LoadedSettings>();
	const [attempt, setAttempt] = useState(0);
	const [edits, setEdits] = useState<Partial<BuildDraft>>({});
	const [buildError, setBuildError] = useFormError();
	const current = loaded?.attempt === attempt ? loaded : undefined;
	const settings = canReadSettings ? current?.settings : unknownBuildSettings;
	const settingsError = canReadSettings ? current?.errorMessage : undefined;
	const draft = buildDraft(settings ?? unknownBuildSettings, edits);
	const push = useImagePush(environmentID, draft, isDepotBuild(draft));
	const loadError = settingsError ?? push?.errorMessage;
	const canBuild =
		hasBuildPermission &&
		!!settings &&
		draft.contextDir.trim() !== '' &&
		(!push || !!push.destination);

	useEffect(() => {
		if (!client || !canReadSettings) return;
		let cancelled = false;
		client.settings.getSettings({ envID: environmentID }).then(
			(result) => {
				if (!cancelled) setLoaded({ attempt, settings: buildSettings(result) });
			},
			(error: unknown) => {
				if (!cancelled) setLoaded({ attempt, errorMessage: friendlyErrorMessage(error) });
			}
		);
		return () => {
			cancelled = true;
		};
	}, [client, canReadSettings, environmentID, attempt]);

	const build = () => {
		if (!client || !settings || !canBuild) return;
		const error = buildDraftError(draft, settings, push?.destination);
		setBuildError(error);
		if (error) return;
		const request = imageBuildRequest(draft, push?.destination);
		const targetName = imageBuildTargetName(request);
		const environmentName =
			useEnvironmentsStore.getState().displayName(environmentID) ??
			useClientManager.getState().activeEnvironmentName;
		const title = `Build ${targetName}`;
		useOperationStore.getState().start({
			kind: 'imageBuild',
			dedupeKey: imageBuildDedupeKey(environmentID, request),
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
	};

	const edit = (changes: Partial<BuildDraft>) =>
		setEdits((previous) => ({ ...previous, ...changes }));

	return {
		draft,
		push,
		edit,
		selectProvider: (provider: string) => {
			edit({ provider });
			setBuildError(undefined);
		},
		selectRegistry: (registryId: string) => {
			if (registryId !== push?.destination?.registryId) edit({ registryId, repository: '' });
		},
		isLoading: canReadSettings && !current,
		canBuild,
		build,
		formError: loadError === undefined ? buildError : formErrorOr(noFormError, loadError),
		errorAction:
			loadError !== undefined
				? {
						title: 'Retry',
						onPress: () => {
							if (settingsError !== undefined) setAttempt((previous) => previous + 1);
							else push?.retry();
						}
					}
				: undefined
	};
}

export type BuildImageModel = ReturnType<typeof useBuildImage>;
