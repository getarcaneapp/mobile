import { describe, expect, it, vi } from 'vite-plus/test';

vi.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove: () => {} }) } }));
vi.mock('@/stores/client-manager', () => ({ useClientManager: { getState: () => ({}) } }));
vi.mock('@/stores/environments-store', () => ({ useEnvironmentsStore: { getState: () => ({}) } }));

import { podmanEnvironmentID } from '@/core/auth/access';
import { podmanCandidateIDs } from '@/core/podman-status-watcher';

const all = () => true;

describe('podman agent selection', () => {
	it('prefers the active agent, otherwise the first readable Podman agent', () => {
		const ids = new Set(['5', '2']);
		expect(podmanEnvironmentID({ activeEnvironmentID: '5', podmanEnvironmentIDs: ids }, all)).toBe(
			'5'
		);
		expect(podmanEnvironmentID({ activeEnvironmentID: '0', podmanEnvironmentIDs: ids }, all)).toBe(
			'2'
		);
		expect(
			podmanEnvironmentID(
				{ activeEnvironmentID: '0', podmanEnvironmentIDs: ids },
				(id) => id === '5'
			)
		).toBe('5');
		expect(
			podmanEnvironmentID({ activeEnvironmentID: '0', podmanEnvironmentIDs: new Set() }, all)
		).toBeUndefined();
	});

	it('checks the active agent and every enabled readable agent once', () => {
		const environments = [
			{ id: '0', enabled: true },
			{ id: '2', enabled: true },
			{ id: '3', enabled: false },
			{ id: '4', enabled: true }
		];
		expect(podmanCandidateIDs(environments, '0', all)).toEqual(['0', '2', '4']);
		expect(podmanCandidateIDs(environments, '0', (id) => id !== '2')).toEqual(['0', '4']);
	});
});
