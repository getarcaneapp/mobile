import { useEffect } from 'react';
import { create } from 'zustand';

import { usePermission } from '@/core/auth/permissions';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import { useClientManager } from '@/stores/client-manager';
import { useAccentColor } from '@/theme/accent';
import type { ActionButtonItem } from '@/ui/components/toolbar';

import { useProjectBackupNavigation, useSupportsProjectBundles } from './project-backup-routes';

type BundleSupport = { backups: boolean; export: boolean };

const unsupported: BundleSupport = { backups: false, export: false };
type Probed<T> = Record<string, { value: T; definitive: boolean } | undefined>;

const useBundleSupportStore = create<Probed<BundleSupport>>(() => ({}));
const useImportSupportStore = create<Probed<boolean>>(() => ({}));

type ProbeResult = { value: boolean; definitive: boolean };

async function probeEndpoint(request: () => Promise<unknown>): Promise<ProbeResult> {
	try {
		await request();
		return { value: true, definitive: true };
	} catch (error) {
		if (isArcaneError(error, 'notFound')) return { value: false, definitive: true };
		return { value: false, definitive: false };
	}
}

async function probeBundleSupport(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	projectID: string,
	canExport: boolean
): Promise<{ support: BundleSupport; definitive: boolean }> {
	const backups = await probeEndpoint(() =>
		client.projectBackups.list({ envID: environmentID, projectID, limit: 1 })
	);
	if (backups.value) return { support: { backups: true, export: true }, definitive: true };
	if (!canExport) return { support: unsupported, definitive: false };
	const exported = await probeEndpoint(() =>
		client.projectBackups.exportOptions({ envID: environmentID, projectID })
	);
	return {
		support: { backups: false, export: exported.value },
		definitive: backups.definitive && exported.definitive
	};
}

function useProjectBundleSupport(
	environmentID: EnvironmentID,
	projectID: string,
	canExport: boolean
): BundleSupport {
	const isV3 = useSupportsProjectBundles();
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const cacheKey = `${generation}:${environmentID}`;
	const support = useBundleSupportStore((s) => s[cacheKey]?.value);

	useEffect(() => {
		if (!isV3 || !client || projectID === '') return;
		if (useBundleSupportStore.getState()[cacheKey]?.definitive) return;
		let cancelled = false;
		void probeBundleSupport(client, environmentID, projectID, canExport).then((probed) => {
			const known = useBundleSupportStore.getState()[cacheKey]?.definitive;
			if (probed.definitive || (!cancelled && !known))
				useBundleSupportStore.setState({
					[cacheKey]: { value: probed.support, definitive: probed.definitive }
				});
		});
		return () => {
			cancelled = true;
		};
	}, [isV3, client, cacheKey, environmentID, projectID, canExport]);

	return isV3 && support ? support : unsupported;
}

export function useProjectBundleActions(
	environmentID: EnvironmentID,
	projectID: string,
	projectName: string
) {
	const accent = useAccentColor();
	const nav = useProjectBackupNavigation();
	const canExport = usePermission('projects:export', environmentID);
	const support = useProjectBundleSupport(environmentID, projectID, canExport);
	const items: ActionButtonItem[] = [];
	if (support.export && canExport) {
		items.push({
			id: 'project-export',
			title: 'Export Project',
			systemImage: 'square.and.arrow.up',
			tint: accent,
			action: () => nav.openExport(environmentID, projectID, projectName)
		});
	}
	return { items, supportsBackups: support.backups };
}

const missingUploadID = '00000000-0000-0000-0000-000000000000';

async function probeImportSupport(client: ArcaneClient, environmentID: EnvironmentID) {
	try {
		await client.uploads.get({
			envID: environmentID,
			kind: 'project-archive',
			id: missingUploadID
		});
		return { value: true, definitive: true };
	} catch (error) {
		if (isArcaneError(error, 'notFound')) return { value: true, definitive: true };
		if (isArcaneError(error, 'validation')) return { value: false, definitive: true };
		return { value: false, definitive: false };
	}
}

export function useCanImportProjects(environmentID: EnvironmentID): boolean {
	const isV3 = useSupportsProjectBundles();
	const canCreate = usePermission('projects:create', environmentID);
	const client = useClientManager((s) => s.client);
	const generation = useClientManager((s) => s.clientGeneration);
	const cacheKey = `${generation}:${environmentID}`;
	const supported = useImportSupportStore((s) => s[cacheKey]?.value ?? false);
	const enabled = isV3 && canCreate;

	useEffect(() => {
		if (!enabled || !client) return;
		if (useImportSupportStore.getState()[cacheKey]?.definitive) return;
		let cancelled = false;
		void probeImportSupport(client, environmentID).then((probed) => {
			const known = useImportSupportStore.getState()[cacheKey]?.definitive;
			if (probed.definitive || (!cancelled && !known))
				useImportSupportStore.setState({ [cacheKey]: probed });
		});
		return () => {
			cancelled = true;
		};
	}, [enabled, client, cacheKey, environmentID]);

	return enabled && supported;
}
