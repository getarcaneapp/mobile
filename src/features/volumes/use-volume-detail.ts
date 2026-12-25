import { useCallback, useEffect, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { deepEqual } from '@/core/deep-equal';
import { friendlyErrorMessage } from '@/core/errors';
import type { CachedClient } from '@/core/networking/cached-client';
import { cachedClient } from '@/core/networking/use-cached-client';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import { Volume, type VolumeSizeInfo } from '@/sdk/models/volume/Volume';
import { useClientManager } from '@/stores/client-manager';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import type { ResourceMetadataItem } from '@/ui/components/resource-detail.types';
import type { ActionButtonItem } from '@/ui/components/toolbar';
import { showToast, Toasts } from '@/ui/toast';

import { useContainerNavigation } from '@/features/containers/container-routes';

import {
	byteString,
	capitalized,
	formattedVolumeDate,
	VolumeRename,
	volumesChanged
} from './volume-model';
import { resolveVolumeConsumers } from './volume-consumers';
import { useVolumeNavigation, volumeCache } from './volume-routes';
import { showErrorAlert } from './volume-support';

const placeholderVolume = (name: string) =>
	Volume.make({ id: name, name, driver: '', mountpoint: '', scope: '', createdAt: '' });

async function fetchConsumers(
	client: ArcaneClient,
	cached: CachedClient,
	environmentID: EnvironmentID,
	ids: string[]
) {
	const path = client.rest.environmentPath(environmentID, 'containers');
	const containers = await cached.getAllPages<ContainerSummary>(
		path,
		environmentID,
		async (start, limit, signal) => {
			const response = await client.withSignal(signal).containers.list({
				envID: environmentID,
				query: { start, limit }
			});
			return { items: response.data, pagination: response.pagination };
		}
	);
	return resolveVolumeConsumers(ids, containers);
}

function volumeSize(sizes: VolumeSizeInfo[], name: string) {
	return sizes.find((s) => s.name === name)?.size ?? 0;
}

export function useVolumeDetail(environmentID: EnvironmentID, name: string) {
	const nav = useVolumeNavigation();
	const containerNav = useContainerNavigation();
	const accent = useAccentColor();
	const [volume, setVolume] = useState<Volume>(
		() => volumeCache.volume(environmentID, name) ?? placeholderVolume(name)
	);
	const [sizeBytes, setSizeBytes] = useState<number>();
	const [loadingSize, setLoadingSize] = useState(false);
	const [resolved, setResolved] = useState<{
		ids: string[];
		consumers: Map<string, ContainerSummary>;
	}>();
	const can = usePermissionCheck();

	useEffect(() => {
		const { client, cacheSessionIdentity } = useClientManager.getState();
		if (!client) return;
		let cancelled = false;
		void client.volumes
			.inspect({ envID: environmentID, name })
			.then((value) => {
				if (cancelled || cacheSessionIdentity !== useClientManager.getState().cacheSessionIdentity)
					return;
				volumeCache.setVolume(environmentID, value);
				setVolume((previous) =>
					deepEqual(previous.containers, value.containers)
						? { ...value, containers: previous.containers }
						: value
				);
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [environmentID, name]);

	const loadSize = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setLoadingSize(true);
		await withCleanup(
			async () => {
				try {
					const path = client.rest.environmentPath(environmentID, 'volumes/sizes');
					const sizes = await client.rest.get<VolumeSizeInfo[]>(path);
					setSizeBytes(volumeSize(sizes, name));
				} catch {}
			},
			() => setLoadingSize(false)
		);
	}, [environmentID, name]);

	useEffect(() => {
		void loadSize();
	}, [loadSize]);

	const containerIDs = volume.containers;
	const consumers = resolved?.ids === containerIDs ? resolved.consumers : undefined;
	useEffect(() => {
		const client = useClientManager.getState().client;
		const cached = cachedClient();
		if (!client || !cached || containerIDs.length === 0) return;
		let cancelled = false;
		void fetchConsumers(client, cached, environmentID, containerIDs)
			.then((matches) => {
				if (!cancelled) setResolved({ ids: containerIDs, consumers: matches });
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [environmentID, containerIDs]);

	const deleteVolume = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		try {
			await client.volumes.remove({ envID: environmentID, name: volume.name });
			volumesChanged(environmentID);
			showToast(Toasts.success('Volume deleted'));
		} catch (error) {
			showErrorAlert(friendlyErrorMessage(error));
		}
	};

	const metadata: ResourceMetadataItem[] = [
		{ label: 'Driver', value: volume.driver, systemImage: 'gearshape' },
		{ label: 'Scope', value: capitalized(volume.scope), systemImage: 'scope' },
		{ label: 'Created', value: formattedVolumeDate(volume.createdAt), systemImage: 'calendar' },
		{
			label: 'Size',
			value:
				sizeBytes !== undefined ? byteString(sizeBytes) : loadingSize ? 'Loading' : 'Unavailable',
			systemImage: 'internaldrive'
		}
	];

	const overflow: ActionButtonItem[] = [];
	if (VolumeRename.isAvailable(volume, environmentID, can)) {
		overflow.push({
			id: 'rename',
			title: 'Rename',
			systemImage: 'pencil',
			tint: accent,
			action: () => nav.openRename(environmentID, volume.name, true)
		});
	}
	overflow.push({
		id: 'delete',
		title: 'Delete',
		systemImage: 'trash',
		tint: systemColors.red,
		role: 'destructive',
		action: () => void deleteVolume()
	});

	return {
		environmentID,
		volume,
		metadata,
		consumers,
		sortedLabels: Object.keys(volume.labels).sort(),
		sortedOptions: Object.keys(volume.options).sort(),
		openBrowse: () => nav.openBrowse(environmentID, volume.name),
		openBackups: () => nav.openBackups(environmentID, volume.name),
		openContainer: (container: ContainerSummary) =>
			containerNav.openDetail(environmentID, container),
		toolbar: {
			primary: {
				id: 'browse',
				title: 'Browse Files',
				systemImage: 'folder',
				tint: accent,
				action: () => nav.openBrowse(environmentID, volume.name)
			} as ActionButtonItem,
			secondary: [
				{
					id: 'backups',
					title: 'Backups',
					systemImage: 'clock.arrow.circlepath',
					tint: accent,
					action: () => nav.openBackups(environmentID, volume.name)
				}
			] as ActionButtonItem[],
			overflow
		}
	};
}

export type VolumeDetailModel = ReturnType<typeof useVolumeDetail>;
