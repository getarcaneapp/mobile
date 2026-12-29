import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@/stores/client-manager', () => ({
	useClientManager: { getState: () => ({ client: undefined }) }
}));
vi.mock('@/stores/pinned-items-store', () => ({ usePinnedItemsStore: {} }));
vi.mock('@/stores/environments-store', () => ({ useEnvironmentsStore: {} }));

import { ListSnapshots } from '@/core/networking/list-snapshots';
import type { PortMapping } from '@/sdk/models/port/PortMapping';
import { EnvironmentPagedList, environmentItem } from '@/stores/environment-paged-list';

import {
	hostString,
	hostStrings,
	loadMorePorts,
	mayHaveUnloadedAddress,
	mergePortItems,
	portGroups
} from '../port-rows';

const mapping = (
	hostIp: string,
	hostPort: number | undefined,
	extra: Partial<PortMapping> = {}
): PortMapping => {
	const port = {
		containerId: 'web-id',
		containerName: 'web',
		hostIp,
		hostPort,
		containerPort: 80,
		protocol: 'tcp',
		isPublished: hostPort !== undefined,
		...extra
	};
	return {
		id: `${port.containerId}:${hostIp}:${hostPort ?? 0}:${port.containerPort}:${port.protocol}`,
		...port
	};
};

const pair = (hostPort: number, extra: Partial<PortMapping> = {}) => [
	mapping('0.0.0.0', hostPort, extra),
	mapping('::', hostPort, extra)
];

const rowsOf = (ports: PortMapping[], environment: { id: string; name?: string } = { id: 'env' }) =>
	mergePortItems(ports.map((port) => environmentItem(port, environment)));

async function pagedList(ports: PortMapping[], pageSize: number) {
	const list = new EnvironmentPagedList<PortMapping>(pageSize);
	const fetch = vi.fn(async (_: string, start: number, limit: number) => ({
		items: ports.slice(start, start + limit),
		pagination: {
			totalItems: ports.length,
			totalPages: Math.ceil(ports.length / limit),
			currentPage: Math.floor(start / limit) + 1,
			itemsPerPage: limit
		}
	}));
	await list.reload([{ id: 'env' }], fetch);
	return { list, fetch, rows: () => mergePortItems(list.getSnapshot().items) };
}

describe('port rows', () => {
	beforeEach(() => ListSnapshots.clear());

	it('shows one row per published port and keeps every address', () => {
		const rows = rowsOf([...pair(8080), mapping('127.0.0.1', 8080), mapping('', undefined)]);
		expect(rows.map((row) => hostString(row.value))).toEqual([
			'0.0.0.0:8080',
			'127.0.0.1:8080',
			'0.0.0.0'
		]);
		expect(hostStrings(rows[0]!)).toEqual(['0.0.0.0:8080', '[::]:8080']);
		expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
	});

	it('keeps the same port in other containers and environments apart', () => {
		const other = { containerId: 'api-id', containerName: 'web' };
		expect(rowsOf([mapping('0.0.0.0', 8080), mapping('::', 8080, other)])).toHaveLength(2);
		const [first] = rowsOf(pair(8080), { id: 'a', name: 'A' });
		const [second] = rowsOf(pair(8080), { id: 'b', name: 'B' });
		expect(first?.id).not.toBe(second?.id);
		expect(first).toMatchObject({ environmentID: 'a', environmentName: 'A' });
	});

	it('finds a merged row by either address', () => {
		const rows = rowsOf([...pair(8080), mapping('127.0.0.1', 9090), mapping('::1', 9090)]);
		const found = (query: string) =>
			portGroups(rows, query).flatMap((group) => group.ports.map((port) => port.value.hostPort));
		expect(found('0.0.0.0')).toEqual([8080]);
		expect(found('::1')).toEqual([9090]);
		expect(found('::')).toEqual([8080, 9090]);
		expect(found('127.0')).toEqual([9090]);
		expect(found('web')).toEqual([8080, 9090]);
		expect(found('10.0')).toEqual([]);
	});

	it('counts and sorts merged rows inside their container', () => {
		const groups = portGroups(
			rowsOf([
				...pair(9000),
				mapping('', undefined, { containerPort: 443 }),
				...pair(80),
				...pair(5432, { containerId: 'db-id', containerName: 'db' })
			]),
			''
		);
		expect(groups.map((group) => [group.container, group.ports.length])).toEqual([
			['db', 1],
			['web', 3]
		]);
		expect(groups[1]?.ports.map((port) => port.value.hostPort)).toEqual([80, 9000, undefined]);
	});

	it('joins a pair split across pages without changing the row identity', async () => {
		for (const split of [pair(8080), pair(8080).reverse()]) {
			const { list, rows } = await pagedList(
				[mapping('0.0.0.0', 80), ...split, mapping('0.0.0.0', 9090)],
				2
			);
			const before = rows();
			expect(before).toHaveLength(2);
			expect(mayHaveUnloadedAddress(before[1]!)).toBe(true);
			await loadMorePorts(list);
			const after = rows();
			expect(after.map((row) => row.id).slice(0, 2)).toEqual(before.map((row) => row.id));
			expect(after).toHaveLength(3);
			expect(hostStrings(after[1]!)).toEqual(['0.0.0.0:8080', '[::]:8080']);
			expect(mayHaveUnloadedAddress(after[1]!)).toBe(false);
		}
	});

	it('keeps loading when a page only completes rows already shown', async () => {
		const ports = [
			mapping('0.0.0.0', 80),
			mapping('0.0.0.0', 81),
			mapping('::', 80),
			mapping('::', 81),
			mapping('0.0.0.0', 82),
			mapping('0.0.0.0', 83),
			mapping('0.0.0.0', 84)
		];
		const { list, fetch, rows } = await pagedList(ports, 2);
		await loadMorePorts(list);
		expect(fetch.mock.calls.map(([, start]) => start)).toEqual([0, 2, 4]);
		expect(rows()).toHaveLength(4);
		await loadMorePorts(list);
		expect(rows()).toHaveLength(5);
		expect(list.getSnapshot().hasMore).toBe(false);
	});

	it('stops loading when a page fails', async () => {
		const { list, fetch, rows } = await pagedList([...pair(80), ...pair(81)], 2);
		fetch.mockRejectedValueOnce(new Error('offline'));
		await loadMorePorts(list);
		expect(fetch).toHaveBeenCalledTimes(2);
		expect(rows()).toHaveLength(1);
		expect(list.getSnapshot().loadMoreError).toBeDefined();
	});
});
