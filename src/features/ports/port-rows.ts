import { localizedStandardCompare } from '@/core/list-sort-order';
import {
	displayHostIP,
	hasDualStackCounterpart,
	hostAddress,
	mergePortBindings,
	type PortBinding
} from '@/core/port-bindings';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { PortMapping } from '@/sdk/models/port/PortMapping';
import type { EnvironmentItem, EnvironmentPagedList } from '@/stores/environment-paged-list';

export type PortItem = EnvironmentItem<PortMapping> & { hostIPs: string[] };

export type PortGroup = {
	id: string;
	container: string;
	environmentID: EnvironmentID;
	environmentName?: string;
	ports: PortItem[];
};

const portBinding = (port: PortMapping): PortBinding => ({
	ip: port.hostIp,
	hostPort: port.hostPort,
	containerPort: port.containerPort,
	protocol: port.protocol
});

export const hostString = (port: PortMapping) => hostAddress(port.hostIp, port.hostPort);

export const hostStrings = (port: PortItem) =>
	port.hostIPs.map((ip) => hostAddress(ip, port.value.hostPort));

export const mayHaveUnloadedAddress = (port: PortItem) =>
	port.hostIPs.length < 2 && hasDualStackCounterpart(portBinding(port.value));

export function mergePortItems(items: readonly EnvironmentItem<PortMapping>[]): PortItem[] {
	return mergePortBindings(
		items,
		(item) => portBinding(item.value),
		(item) => `${item.environmentID}:${item.value.containerId}`
	).map(({ key, items: bindings }) => ({
		...bindings[0],
		id: key,
		hostIPs: [...new Set(bindings.map((binding) => displayHostIP(binding.value.hostIp)))]
	}));
}

export async function loadMorePorts(
	list: Pick<EnvironmentPagedList<PortMapping>, 'getSnapshot' | 'loadMore'>
): Promise<void> {
	const rows = mergePortItems(list.getSnapshot().items).length;
	while (true) {
		const loaded = list.getSnapshot().items.length;
		await list.loadMore();
		const { items, hasMore } = list.getSnapshot();
		if (!hasMore || items.length <= loaded || mergePortItems(items).length > rows) return;
	}
}

function filteredPorts(ports: PortItem[], query: string) {
	const trimmed = query.trim();
	if (trimmed === '') return ports;
	const lower = trimmed.toLocaleLowerCase();
	const has = (value: string) => value.toLocaleLowerCase().includes(lower);
	return ports.filter(
		({ value: port, hostIPs }) =>
			has(port.containerName) ||
			has(port.protocol) ||
			String(port.containerPort).includes(trimmed) ||
			(port.hostPort === undefined ? '' : String(port.hostPort)).includes(trimmed) ||
			hostIPs.some(has)
	);
}

export function portGroups(ports: PortItem[], query: string): PortGroup[] {
	const groups = new Map<string, PortItem[]>();
	for (const port of filteredPorts(ports, query)) {
		const key = `${port.environmentID}\u0000${port.value.containerName}`;
		const group = groups.get(key) ?? [];
		group.push(port);
		groups.set(key, group);
	}
	return [...groups.values()]
		.flatMap((items) => {
			const [first] = items;
			if (!first) return [];
			return {
				id:
					first.environmentName === undefined
						? first.value.containerName
						: `${first.environmentID}/${first.value.containerName}`,
				container: first.value.containerName,
				environmentID: first.environmentID,
				environmentName: first.environmentName,
				ports: [...items].sort((lhs, rhs) => {
					const lhsHost = lhs.value.hostPort ?? Number.MAX_SAFE_INTEGER;
					const rhsHost = rhs.value.hostPort ?? Number.MAX_SAFE_INTEGER;
					if (lhsHost !== rhsHost) return lhsHost - rhsHost;
					return lhs.value.containerPort - rhs.value.containerPort;
				})
			};
		})
		.sort((a, b) => {
			const order = localizedStandardCompare(a.container, b.container);
			if (order !== 0) return order;
			return localizedStandardCompare(a.environmentName ?? '', b.environmentName ?? '');
		});
}
