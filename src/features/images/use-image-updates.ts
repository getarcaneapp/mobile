import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import type { CachedClient } from '@/core/networking/cached-client';
import { cachedClient } from '@/core/networking/use-cached-client';
import { withCleanup } from '@/core/with-cleanup';
import { routePayloads } from '@/features/containers/container-routes';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ImageSummary } from '@/sdk/models/image/ImageSummary';
import { ImageUpdateInfo } from '@/sdk/models/image/ImageUpdateInfo';
import type { ImageUpdateResponse, ImageUpdateSummary } from '@/sdk/models/imageUpdate/ImageUpdate';
import { useClientManager } from '@/stores/client-manager';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { showToast, Toasts } from '@/ui/toast';

import { taggedReferences } from './image-model';

async function loadUpdateSummary(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	setSummary: (summary: ImageUpdateSummary) => void,
	setErrorMessage: (message: string | undefined) => void
) {
	try {
		const loaded = await client.images.updateSummary({ envID: environmentID });
		setSummary(loaded);
		setErrorMessage(undefined);
		const manager = useClientManager.getState();
		void useImageUpdateCountStore
			.getState()
			.refreshCount(environmentID, manager.client, manager.currentUser?.id);
	} catch (error) {
		setErrorMessage(friendlyErrorMessage(error));
	}
}

const refsPerRequest = 50;

async function loadAllImages(
	client: ArcaneClient,
	cached: CachedClient,
	environmentID: EnvironmentID,
	setImages: (images: ImageSummary[]) => void
) {
	try {
		const images = await cached.getAllPages<ImageSummary>(
			client.rest.environmentPath(environmentID, 'images'),
			environmentID,
			async (start, limit, signal) => {
				const response = await client.withSignal(signal).images.list({
					envID: environmentID,
					query: { start, limit }
				});
				return { items: response.data, pagination: response.pagination };
			}
		);
		setImages(images);
	} catch {}
}

async function loadUpdatesByRefs(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	taggedRefs: string[],
	setByRef: (byRef: Record<string, ImageUpdateResponse>) => void
) {
	const chunks: string[][] = [];
	for (let index = 0; index < taggedRefs.length; index += refsPerRequest)
		chunks.push(taggedRefs.slice(index, index + refsPerRequest));
	try {
		const maps = await Promise.all(
			chunks.map((imageRefs) => client.images.updateInfoByRefs({ envID: environmentID, imageRefs }))
		);
		const next: Record<string, ImageUpdateResponse> = {};
		for (const map of maps)
			for (const [ref, info] of Object.entries(map))
				if (info) next[ref] = ImageUpdateInfo.asUpdateResponse(info);
		setByRef(next);
	} catch {}
}

export function useImageUpdates() {
	const { envID = '0', token } = useLocalSearchParams<{ envID?: string; token?: string }>();
	const environmentID = envID;
	const [images, setImages] = useState<ImageSummary[]>(
		() => routePayloads.get<ImageSummary[]>(token) ?? []
	);
	useEffect(() => () => routePayloads.delete(token), [token]);
	const [summary, setSummary] = useState<ImageUpdateSummary>();
	const [byRef, setByRef] = useState<Record<string, ImageUpdateResponse>>({});
	const [isScanning, setIsScanning] = useState(false);
	const [checkingRef, setCheckingRef] = useState<string>();
	const [errorMessage, setErrorMessage] = useState<string>();
	const [loadingSummary, setLoadingSummary] = useState(false);

	const taggedRefs = useMemo(
		() => [...new Set(images.flatMap((image) => taggedReferences(image.repoTags)))],
		[images]
	);

	const loadSummary = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setLoadingSummary(true);
		await withCleanup(
			() => loadUpdateSummary(client, environmentID, setSummary, setErrorMessage),
			() => setLoadingSummary(false)
		);
	}, [environmentID]);

	const loadImages = useCallback(async () => {
		const client = useClientManager.getState().client;
		const cached = cachedClient();
		if (!client || !cached) return;
		await loadAllImages(client, cached, environmentID, setImages);
	}, [environmentID]);

	useEffect(() => {
		void loadImages();
	}, [loadImages]);

	const loadByRefs = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client || taggedRefs.length === 0) return;
		await loadUpdatesByRefs(client, environmentID, taggedRefs, setByRef);
	}, [environmentID, taggedRefs]);

	const reload = useCallback(async () => {
		await loadSummary();
		await loadByRefs();
	}, [loadSummary, loadByRefs]);

	useEffect(() => {
		void loadSummary();
	}, [loadSummary]);

	useEffect(() => {
		void loadByRefs();
	}, [loadByRefs]);

	const recheck = async (ref: string) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setCheckingRef(ref);
		await withCleanup(
			async () => {
				try {
					const result = await client.images.checkUpdateByRef({
						envID: environmentID,
						imageRef: ref
					});
					setByRef((current) => ({ ...current, [ref]: result }));
					await loadSummary();
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setCheckingRef(undefined)
		);
	};

	const scanAll = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsScanning(true);
		await withCleanup(
			async () => {
				try {
					await client.images.checkAllUpdates({ envID: environmentID });
					await loadSummary();
					await loadByRefs();
					showToast(Toasts.success('Update check complete'));
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsScanning(false)
		);
	};

	return {
		summary,
		byRef,
		taggedRefs,
		isScanning,
		checkingRef,
		errorMessage,
		loadingSummary,
		reload,
		recheck: (ref: string) => void recheck(ref),
		scanAll: () => void scanAll()
	};
}
