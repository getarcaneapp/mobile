import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { create } from 'zustand';

import { useTabStackGroup } from '@/features/navigation/tab-stack-group';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { ProjectBackup } from '@/sdk/models/project/ProjectBackup';
import { useClientManager } from '@/stores/client-manager';

import { routePayloads } from './project-routes';

type BackupVersionState = {
	versions: Readonly<Record<string, number>>;
	bump: (environmentID: EnvironmentID, projectID: string) => void;
};

const versionKey = (environmentID: EnvironmentID, projectID: string) =>
	`${environmentID}/${projectID}`;

export const useProjectBackupVersions = create<BackupVersionState>((set) => ({
	versions: {},
	bump: (environmentID, projectID) =>
		set((state) => {
			const key = versionKey(environmentID, projectID);
			return { versions: { ...state.versions, [key]: (state.versions[key] ?? 0) + 1 } };
		})
}));

export function useProjectBackupVersion(environmentID: EnvironmentID, projectID: string): number {
	return useProjectBackupVersions((s) => s.versions[versionKey(environmentID, projectID)] ?? 0);
}

export function useSupportsProjectBundles(): boolean {
	return useClientManager((s) => s.apiGeneration === 'v3');
}

export type ProjectBackupRestoreMode = 'restore' | 'new';

export type ProjectBackupRestorePayload = {
	backup: ProjectBackup;
	mode: ProjectBackupRestoreMode;
	projectName: string;
	running: boolean;
};

type Params = Record<string, string | undefined>;

function query(params: Params) {
	const entries = Object.entries(params).filter(
		(entry): entry is [string, string] => entry[1] !== undefined
	);
	return entries.length === 0
		? ''
		: `?${entries.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

export function useProjectBackupNavigation() {
	const router = useRouter();
	const group = useTabStackGroup('(projects)');
	return useMemo(() => {
		const href = (path: string, params: Params = {}) =>
			`/(tabs)/${group}/${path}${query(params)}` as Href;
		const projectPath = (id: string, suffix: string) =>
			`project/${encodeURIComponent(id)}${suffix}`;
		return {
			router,
			openBackups: (environmentID: EnvironmentID, projectID: string, name: string) =>
				router.push(href(projectPath(projectID, '/backups'), { envID: environmentID, name })),
			openCreate: (environmentID: EnvironmentID, projectID: string) =>
				router.push(href(projectPath(projectID, '/backup-create'), { envID: environmentID })),
			openRestore: (
				environmentID: EnvironmentID,
				projectID: string,
				payload: ProjectBackupRestorePayload
			) =>
				router.push(
					href(projectPath(projectID, '/backup-restore'), {
						envID: environmentID,
						token: routePayloads.put(payload)
					})
				),
			openPolicies: (environmentID: EnvironmentID, projectID: string) =>
				router.push(href(projectPath(projectID, '/backup-policies'), { envID: environmentID })),
			openExport: (environmentID: EnvironmentID, projectID: string, name: string) =>
				router.push(href(projectPath(projectID, '/export'), { envID: environmentID, name })),
			openImport: (environmentID: EnvironmentID) =>
				router.push(href('project-import', { envID: environmentID }))
		};
	}, [router, group]);
}
