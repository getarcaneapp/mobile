import { randomUUID } from 'expo-crypto';

import { cachedClient } from '@/core/networking/use-cached-client';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { ArcaneRequestOptions } from '@/sdk/http/requestOptions';
import { useClientManager } from '@/stores/client-manager';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { streamOperationEvents, useOperationStore } from '@/stores/operation-store';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

import { parseImageNameAndTag } from './image-model';

export function invalidateImageCaches(environmentID: EnvironmentID) {
	const client = useClientManager.getState().client;
	const cached = cachedClient();
	if (!client || !cached) return;
	cached.invalidate(environmentID, [
		client.rest.environmentPath(environmentID, 'images') + '*',
		client.rest.environmentPath(environmentID, 'images/*')
	]);
}

export function imagesChanged(environmentID: EnvironmentID) {
	invalidateImageCaches(environmentID);
	useResourceMutationStore.getState().markChanged('images', environmentID);
}

export function activityBatchScopedClient(client: ArcaneClient): ArcaneClient {
	return client.withRequestOptions(
		ArcaneRequestOptions.withActivityBatchID(randomUUID().toLowerCase())
	);
}

export function startImagePull(
	environmentID: EnvironmentID,
	reference: string,
	environmentName: string,
	presentSheet?: () => void
): boolean {
	const baseClient = useClientManager.getState().client;
	if (!baseClient) return false;
	const title = `Pull ${reference}`;
	return useOperationStore.getState().start({
		kind: 'imagePull',
		dedupeKey: `image-pull:${environmentID}:${reference}`,
		envID: environmentID,
		targetID: reference,
		targetName: reference,
		environmentName,
		title,
		reopenLabel: `${title} · ${environmentName}`,
		systemImage: 'arrow.down',
		initialPhase: 'Pulling',
		presentation: 'stream',
		presentSheet,
		presentImmediately: false,
		run: async (ctx) => {
			const activeClient = useClientManager.getState().client;
			if (!activeClient) throw new Error('Not connected');
			const { name, tag } = parseImageNameAndTag(reference);
			const stream = activeClient
				.withSignal(ctx.signal)
				.images.pullStream({ envID: environmentID, options: { imageName: name, tag } });
			await streamOperationEvents(stream.withSignal(ctx.signal), ctx, {
				trackPullLayers: true
			});
		},
		onSuccess: async () => {
			const activeClient = useClientManager.getState().client ?? baseClient;
			invalidateImageCaches(environmentID);
			await useImageUpdateCountStore
				.getState()
				.refreshCount(environmentID, activeClient, useClientManager.getState().currentUser?.id);
			useResourceMutationStore.getState().markChanged('images', environmentID);
		}
	});
}
