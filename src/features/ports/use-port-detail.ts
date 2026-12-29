import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { PaginationLoader, resourcePage } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { useClientManager } from '@/stores/client-manager';
import { environmentItem } from '@/stores/environment-paged-list';

import { screenCache } from '@/features/networks/tab-routes';

import { hostStrings, mayHaveUnloadedAddress, mergePortItems, type PortItem } from './port-rows';
import { portCacheKey } from './use-ports-list';

async function loadAllAddresses(
	client: ArcaneClient,
	port: PortItem
): Promise<PortItem | undefined> {
	const envID = port.environmentID;
	const search = String(port.value.hostPort);
	const bindings = await PaginationLoader.collect(async (start, limit) =>
		resourcePage(await client.ports.list({ envID, query: { search, start, limit } }))
	);
	const environment = { id: envID, name: port.environmentName };
	return mergePortItems(bindings.map((binding) => environmentItem(binding, environment))).find(
		(item) => item.id === port.id
	);
}

export function usePortDetail() {
	const { id = '' } = useLocalSearchParams<{ id?: string }>();
	const client = useClientManager((s) => s.client);
	const [item, setItem] = useState(() => screenCache.get<PortItem>(portCacheKey(id)));

	useEffect(() => {
		if (!client || !item || !mayHaveUnloadedAddress(item)) return;
		let active = true;
		loadAllAddresses(client, item).then(
			(loaded) => {
				if (active && loaded && loaded.hostIPs.length > item.hostIPs.length) setItem(loaded);
			},
			() => {}
		);
		return () => {
			active = false;
		};
	}, [client, item]);

	return { port: item?.value, addresses: item ? hostStrings(item) : [] };
}
