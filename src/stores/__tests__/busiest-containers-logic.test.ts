import { expect, it } from 'vite-plus/test';

import { decodeBusiestSnapshot } from '@/stores/busiest-containers-logic';

it('accepts a cached ranking and rejects damaged ones', () => {
	const rankings = { cpuUsage: { '0': [{ id: 'web' }] } };
	expect(decodeBusiestSnapshot({ updatedAt: 1, rankings })).toEqual({ updatedAt: 1, rankings });
	for (const damaged of [
		null,
		{ rankings },
		{ updatedAt: 1, rankings: null },
		{ updatedAt: 1, rankings: { cpuUsage: null } },
		{ updatedAt: 1, rankings: { cpuUsage: { '0': [null] } } }
	])
		expect(decodeBusiestSnapshot(damaged)).toBeUndefined();
});
