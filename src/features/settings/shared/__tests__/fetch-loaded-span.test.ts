import { describe, expect, it } from 'vite-plus/test';

import type { PaginatedResponse } from '@/sdk/pagination/PaginatedResponse';

import { fetchLoadedSpan } from '../fetch-loaded-span';

function pager(total: number, cap = 100) {
	const calls: [number, number][] = [];
	const fetchPage = async (start: number, limit: number): Promise<PaginatedResponse<number>> => {
		calls.push([start, limit]);
		const size = Math.min(limit, cap);
		const data = Array.from(
			{ length: Math.max(0, Math.min(size, total - start)) },
			(_, i) => start + i
		);
		return {
			success: true,
			data,
			pagination: {
				totalItems: total,
				totalPages: Math.ceil(total / size),
				currentPage: Math.floor(start / size) + 1,
				itemsPerPage: size
			}
		};
	};
	return { calls, fetchPage };
}

describe('fetchLoadedSpan', () => {
	it('fetches a single page when nothing was loaded', async () => {
		const { calls, fetchPage } = pager(500);
		const response = await fetchLoadedSpan(fetchPage, 0, 50);
		expect(calls).toEqual([[0, 50]]);
		expect(response.data).toHaveLength(50);
		expect(response.pagination.itemsPerPage).toBe(50);
	});

	it('refetches every loaded page in page-sized chunks', async () => {
		const { calls, fetchPage } = pager(500);
		const response = await fetchLoadedSpan(fetchPage, 150, 50);
		expect(calls).toEqual([
			[0, 50],
			[50, 50],
			[100, 50]
		]);
		expect(response.data).toEqual(Array.from({ length: 150 }, (_, i) => i));
		expect(response.pagination.itemsPerPage).toBe(150);
		expect(response.pagination.totalItems).toBe(500);
	});

	it('stops when the server runs out of items', async () => {
		const { calls, fetchPage } = pager(70);
		const response = await fetchLoadedSpan(fetchPage, 150, 50);
		expect(calls).toEqual([
			[0, 50],
			[50, 50]
		]);
		expect(response.data).toHaveLength(70);
	});

	it('stops when the server reports no next page', async () => {
		const fetchPage = async (): Promise<PaginatedResponse<number>> => ({
			success: true,
			data: [1, 2],
			pagination: {
				totalItems: -1,
				totalPages: -1,
				currentPage: 1,
				itemsPerPage: 2,
				hasNextPage: false
			}
		});
		const response = await fetchLoadedSpan(fetchPage, 10, 2);
		expect(response.data).toEqual([1, 2]);
	});
});
