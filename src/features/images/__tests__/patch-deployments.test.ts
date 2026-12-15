import { describe, expect, it, vi } from 'vite-plus/test';

vi.mock('@/stores/client-manager', () => ({ useClientManager: () => undefined }));
vi.mock('@/core/auth/permissions', () => ({ usePermission: () => false }));
vi.mock('@/ui/components/delete-confirmation', () => ({ presentDeleteConfirmation: () => {} }));
vi.mock('@/ui/toast', () => ({ showToast: () => {}, Toasts: {} }));
vi.mock('expo-router', () => ({ useFocusEffect: () => {} }));

import { PatchDeployment } from '@/sdk/models/updater/PatchDeployment';

import { patchDeploymentSubtitle, sortPatchDeployments } from '../security/use-patch-deployments';

const row = (overrides: Record<string, unknown> = {}) =>
	PatchDeployment.decode({
		id: 'd1',
		patchId: 'p1',
		workload: 'web',
		sourceRef: 'nginx:1.27',
		previousRef: 'nginx:1.27',
		previousImageId: 'sha256:old',
		patchedRef: 'nginx:1.27-patched',
		patchedImageId: 'sha256:new',
		status: 'pending',
		...overrides
	});

describe('patch deployments', () => {
	it('offers approve and reject only while pending, and rollback only with a rollback tag', () => {
		expect(PatchDeployment.decisions(row())).toEqual(['approve', 'reject']);
		expect(PatchDeployment.decisions(row({ status: 'deployed' }))).toEqual([]);
		expect(
			PatchDeployment.decisions(row({ status: 'deployed', rollbackRef: 'arcane-rollback:web' }))
		).toEqual(['rollback']);
		expect(PatchDeployment.decisions(row({ status: 'rejected' }))).toEqual([]);
		expect(PatchDeployment.decisions(row({ status: 'rolled_back' }))).toEqual([]);
	});

	it('decodes missing fields and non-array payloads safely', () => {
		expect(PatchDeployment.decodeList(null)).toEqual([]);
		expect(PatchDeployment.decode({ id: 'x', rollbackRef: '' }).rollbackRef).toBeUndefined();
	});

	it('lists pending proposals first and shows the image the workload runs', () => {
		const sorted = sortPatchDeployments([
			row({ id: 'a', workload: 'api', status: 'deployed' }),
			row({ id: 'b', workload: 'worker' }),
			row({ id: 'c', workload: 'db', status: 'rolled_back' })
		]);
		expect(sorted.map((d) => d.id)).toEqual(['b', 'a', 'c']);
		expect(patchDeploymentSubtitle(row())).toBe('Awaiting Approval · nginx:1.27-patched');
		expect(patchDeploymentSubtitle(row({ status: 'rolled_back' }))).toBe(
			'Rolled Back · nginx:1.27'
		);
	});
});
