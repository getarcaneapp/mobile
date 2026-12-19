import { create } from 'zustand';

import { ListSnapshots } from '@/core/networking/list-snapshots';
import type { EnvironmentID } from '@/sdk/client/environment';

export type ResourceKind =
	| 'containers'
	| 'images'
	| 'projects'
	| 'volumes'
	| 'networks'
	| 'environments'
	| 'swarm'
	| 'podman';

export const versionKey = (kind: ResourceKind, envID?: EnvironmentID) =>
	`${kind}::${envID ?? '_global_'}`;

type ResourceMutationState = {
	versions: Readonly<Record<string, number>>;
	version: (kind: ResourceKind, envID?: EnvironmentID) => number;
	markChanged: (kind: ResourceKind, envID?: EnvironmentID) => void;
	markChangedBatch: (
		changes: ReadonlyMap<ResourceKind, ReadonlySet<EnvironmentID | undefined>>
	) => void;
};

export const useResourceMutationStore = create<ResourceMutationState>((set, get) => ({
	versions: {},
	version: (kind, envID) => get().versions[versionKey(kind, envID)] ?? 0,
	markChanged: (kind, envID) => get().markChangedBatch(new Map([[kind, new Set([envID])]])),
	markChangedBatch: (changes) => {
		if (!changes.size) return;
		const versions = { ...get().versions };
		for (const [kind, ids] of changes) {
			ListSnapshots.clearResource(kind);
			for (const id of ids) {
				const key = versionKey(kind, id);
				versions[key] = (versions[key] ?? 0) + 1;
			}
		}
		set({ versions });
	}
}));

export function useResourceVersion(kind: ResourceKind, envID?: EnvironmentID): number {
	return useResourceMutationStore((s) => s.versions[versionKey(kind, envID)] ?? 0);
}

export function useResourceVersionIn(
	kind: ResourceKind,
	environments: readonly { id: EnvironmentID }[]
): number {
	return useResourceMutationStore((s) =>
		environments.reduce(
			(total, environment) => total + (s.versions[versionKey(kind, environment.id)] ?? 0),
			0
		)
	);
}
