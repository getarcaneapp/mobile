import { D } from '../base/decoding';

export type PatchDeploymentStatus =
	| 'pending'
	| 'deployed'
	| 'rolled_back'
	| 'rejected'
	| (string & {});

export type PatchDeploymentDecision = 'approve' | 'reject' | 'rollback';

export interface PatchDeployment {
	id: string;
	patchId: string;
	workload: string;
	sourceRef: string;
	previousRef: string;
	previousImageId: string;
	rollbackRef?: string;
	patchedRef: string;
	patchedImageId: string;
	status: PatchDeploymentStatus;
}

export const PatchDeployment = {
	decode(this: void, raw: unknown): PatchDeployment {
		const o = D.object(raw, 'PatchDeployment');
		return {
			id: D.string(o, 'id'),
			patchId: D.optString(o, 'patchId') ?? '',
			workload: D.optString(o, 'workload') ?? '',
			sourceRef: D.optString(o, 'sourceRef') ?? '',
			previousRef: D.optString(o, 'previousRef') ?? '',
			previousImageId: D.optString(o, 'previousImageId') ?? '',
			rollbackRef: D.optString(o, 'rollbackRef') || undefined,
			patchedRef: D.optString(o, 'patchedRef') ?? '',
			patchedImageId: D.optString(o, 'patchedImageId') ?? '',
			status: D.optString(o, 'status') ?? ''
		};
	},

	decodeList(this: void, raw: unknown): PatchDeployment[] {
		return Array.isArray(raw) ? raw.map(PatchDeployment.decode) : [];
	},

	decisions(this: void, deployment: PatchDeployment): PatchDeploymentDecision[] {
		if (deployment.status === 'pending') return ['approve', 'reject'];
		if (deployment.status === 'deployed' && deployment.rollbackRef) return ['rollback'];
		return [];
	}
} as const;
