import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { localizedStandardCompare } from '@/core/list-sort-order';
import { cachedClient } from '@/core/networking/use-cached-client';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import { useClientManager } from '@/stores/client-manager';
import { useFormError } from '@/ui/components/form-error-state';
import { useChangedSinceOpen, useUnsavedChanges } from '@/ui/components/use-unsaved-changes';
import { showToast, Toasts } from '@/ui/toast';

import { containerDisplayName } from '@/features/containers/container-model';
import { useUnmounted } from '@/features/volumes/volume-support';

import { networkMembershipChanged, networksChanged } from './network-actions';
import { routePayloads } from './tab-routes';

export const networkDrivers = [
	{ label: 'Bridge', value: 'bridge' },
	{ label: 'Host', value: 'host' },
	{ label: 'Overlay', value: 'overlay' },
	{ label: 'Macvlan', value: 'macvlan' },
	{ label: 'None', value: 'none' }
];

function createNetworkBody(fields: {
	name: string;
	driver: string;
	isInternal: boolean;
	subnet: string;
	gateway: string;
	ipRange: string;
}) {
	const options: Record<string, unknown> = {
		driver: fields.driver,
		internal: fields.isInternal
	};
	const trimmedSubnet = fields.subnet.trim();
	const trimmedGateway = fields.gateway.trim();
	const trimmedRange = fields.ipRange.trim();
	if (trimmedSubnet !== '' || trimmedGateway !== '' || trimmedRange !== '') {
		const config: Record<string, string> = {};
		if (trimmedSubnet !== '') config.subnet = trimmedSubnet;
		if (trimmedGateway !== '') config.gateway = trimmedGateway;
		if (trimmedRange !== '') config.ipRange = trimmedRange;
		options.ipam = { config: [config] };
	}
	return { name: fields.name.trim(), options };
}

async function notifyConnected(payload: ConnectSheetPayload | undefined) {
	await payload?.onConnected();
}

function useDismiss() {
	const router = useRouter();
	const unmounted = useUnmounted();
	return () => {
		if (!unmounted.current && router.canGoBack()) router.back();
	};
}

export function useCreateNetwork(environmentID: EnvironmentID) {
	const dismiss = useDismiss();
	const [name, setName] = useState('');
	const [driver, setDriver] = useState('bridge');
	const [isInternal, setIsInternal] = useState(false);
	const [subnet, setSubnet] = useState('');
	const [gateway, setGateway] = useState('');
	const [ipRange, setIPRange] = useState('');
	const hasChanges = useChangedSinceOpen({ name, driver, isInternal, subnet, gateway, ipRange });
	const leave = useUnsavedChanges(hasChanges);
	const [isLoading, setIsLoading] = useState(false);
	const [formError, setFormError] = useFormError();

	const createNetwork = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsLoading(true);
		setFormError(undefined);
		await withCleanup(
			async () => {
				try {
					const body = createNetworkBody({ name, driver, isInternal, subnet, gateway, ipRange });
					await client.rest.post<unknown>(client.rest.environmentPath(environmentID, 'networks'), {
						body
					});
					networksChanged(environmentID);
					showToast(Toasts.success('Network created'));
					leave();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	};

	return {
		name,
		setName,
		driver,
		setDriver,
		isInternal,
		setIsInternal,
		subnet,
		setSubnet,
		gateway,
		setGateway,
		ipRange,
		setIPRange,
		formError,
		canCreate: name.trim() !== '' && !isLoading,
		footer: isInternal
			? 'Internal networks block external connectivity for attached containers.'
			: undefined,
		cancel: dismiss,
		create: () => void createNetwork()
	};
}

export type ConnectSheetPayload = {
	excludedContainerIDs: Set<string>;
	onConnected: () => Promise<void> | void;
};

export function useConnectNetworkContainer(args: {
	environmentID: EnvironmentID;
	networkID: string;
	token?: string;
}) {
	const { environmentID, networkID, token } = args;
	const dismiss = useDismiss();
	const [payload] = useState(() => routePayloads.get<ConnectSheetPayload>(token));
	useEffect(() => () => routePayloads.delete(token), [token]);
	const [containers, setContainers] = useState<ContainerSummary[]>([]);
	const [isLoading, setIsLoading] = useState(() => cachedClient() !== undefined);
	const [selectedID, setSelectedID] = useState<string>();
	const [aliases, setAliases] = useState('');
	const [ipv4, setIPv4] = useState('');
	const [isSubmitting, setIsSubmitting] = useState(false);
	const [formError, setFormError] = useFormError();

	useEffect(() => {
		const client = useClientManager.getState().client;
		const cached = cachedClient();
		if (!client || !cached) return;
		let cancelled = false;
		void cached
			.getAllPages<ContainerSummary>(
				client.rest.environmentPath(environmentID, 'containers'),
				environmentID,
				async (start, limit, signal) => {
					const response = await client.withSignal(signal).containers.list({
						envID: environmentID,
						query: { start, limit }
					});
					return { items: response.data, pagination: response.pagination };
				}
			)
			.then((items) => {
				if (!cancelled) setContainers(items);
			})
			.catch((error: unknown) => {
				if (!cancelled) setFormError(friendlyErrorMessage(error));
			})
			.finally(() => {
				if (!cancelled) setIsLoading(false);
			});
		return () => {
			cancelled = true;
		};
	}, [environmentID, setFormError]);

	const candidates = useMemo(() => {
		const excluded = payload?.excludedContainerIDs ?? new Set<string>();
		return containers
			.filter((container) => !excluded.has(container.id))
			.sort((a, b) => localizedStandardCompare(containerDisplayName(a), containerDisplayName(b)));
	}, [containers, payload]);

	const connect = async () => {
		const client = useClientManager.getState().client;
		if (!client || selectedID === undefined) return;
		setIsSubmitting(true);
		setFormError(undefined);
		const aliasList = aliases
			.split(',')
			.map((alias) => alias.trim())
			.filter((alias) => alias !== '');
		const address = ipv4.trim();
		const body = {
			containerId: selectedID,
			aliases: aliasList.length === 0 ? undefined : aliasList,
			ipv4Address: address === '' ? undefined : address
		};
		await withCleanup(
			async () => {
				try {
					await client.rest.postVoid(
						client.rest.environmentPath(environmentID, `networks/${networkID}/connect`),
						{ body }
					);
					showToast(Toasts.success('Container connected'));
					networkMembershipChanged(environmentID);
					await notifyConnected(payload);
					dismiss();
				} catch (error) {
					setFormError(friendlyErrorMessage(error));
				}
			},
			() => setIsSubmitting(false)
		);
	};

	return {
		containers,
		candidates,
		isLoading,
		selectedID,
		setSelectedID,
		aliases,
		setAliases,
		ipv4,
		setIPv4,
		isSubmitting,
		formError,
		canConnect: selectedID !== undefined && !isSubmitting,
		cancel: dismiss,
		connect: () => void connect()
	};
}
