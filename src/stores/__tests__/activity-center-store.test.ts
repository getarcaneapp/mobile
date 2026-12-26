import { expect, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { Activity } from '@/sdk/models/activity/Activity';
import { createActivityCenterStore } from '@/stores/activity-center-store';

const activity = (id: string, latestMessage: string) =>
	({
		id,
		environmentID: '0',
		type: 'image_pull',
		status: 'success',
		step: '',
		latestMessage,
		startedAt: '2026-01-01T00:00:00Z',
		createdAt: '2026-01-01T00:00:00Z'
	}) as unknown as Activity;

it('keeps unchanged activity rows identical when another row changes', async () => {
	const pagination = { totalPages: 1, totalItems: 2, currentPage: 1, itemsPerPage: 50 };
	const listPaginated = vi
		.fn()
		.mockResolvedValueOnce({ data: [activity('a', 'one'), activity('b', 'one')], pagination })
		.mockResolvedValue({ data: [activity('a', 'one'), activity('b', 'two')], pagination });
	const client = {
		transport: {},
		environments: {
			list: async () => ({
				data: [{ id: '0', name: 'Local' }],
				pagination: { ...pagination, totalItems: 1 }
			})
		},
		activities: { listPaginated }
	} as unknown as ArcaneClient;
	const store = createActivityCenterStore();
	store.getState().configure(client);
	await store.getState().load();
	const before = store.getState().historyItems;
	await store.getState().load({ refresh: true });
	const after = store.getState().historyItems;
	expect(after).toHaveLength(2);
	expect(after[0]).toBe(before[0]);
	expect(after[1]).not.toBe(before[1]);
});
