import type { PaginatedResponse } from '@/sdk/pagination/PaginatedResponse';

function hasNextChunk<Item>(response: PaginatedResponse<Item>, loaded: number): boolean {
	if (response.data.length === 0) return false;
	const { hasNextPage, totalItems } = response.pagination;
	if (hasNextPage === false) return false;
	return totalItems < 0 || loaded < totalItems;
}

export async function fetchLoadedSpan<Item>(
	fetchPage: (start: number, limit: number) => Promise<PaginatedResponse<Item>>,
	count: number,
	pageSize: number
): Promise<PaginatedResponse<Item>> {
	let response = await fetchPage(0, pageSize);
	const data = [...response.data];
	while (data.length < count && hasNextChunk(response, data.length)) {
		response = await fetchPage(data.length, pageSize);
		data.push(...response.data);
	}
	return { ...response, data, pagination: { ...response.pagination, itemsPerPage: data.length } };
}
