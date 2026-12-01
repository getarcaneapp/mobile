import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { hasPermission } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { showToast, Toasts } from '@/ui/toast';

import { useSecurityNavigation } from './security-routes';
import {
	ignoreKey,
	scanSummary,
	severityQuery,
	vulnerabilityRecord,
	type IgnoredVulnerability,
	type ScannerStatus,
	type ScanSummary,
	type VulnerabilityRecord,
	type VulnerabilitySeverity
} from './vulnerability-model';

export type ImageVulnerabilitiesProps = {
	imageID: string;
	imageDisplayName: string;
	environmentID: EnvironmentID;
	embedded?: boolean;
};

const pageSize = 50;
const scanPollInterval = 2000;
const scanPollLimit = 150;

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function waitForScanToFinish(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	imageID: string
) {
	for (let attempt = 0; attempt < scanPollLimit; attempt += 1) {
		const summary = await client.vulnerabilities
			.scanSummary({ envID: environmentID, imageId: imageID })
			.catch(() => undefined);
		if (summary && summary.status !== 'pending' && summary.status !== 'scanning') return summary;
		await pause(scanPollInterval);
	}
	return undefined;
}

const withoutKey = (current: Record<string, IgnoredVulnerability>, key: string) => {
	const { [key]: _removed, ...rest } = current;
	return rest;
};

type VulnerabilitiesLive = {
	generation: number;
	page: number;
	isLoading: boolean;
	hasMore: boolean;
	selectedSeverities: VulnerabilitySeverity[];
	vulnerabilities: VulnerabilityRecord[];
};

async function loadVulnerabilityPage({
	client,
	live,
	environmentID,
	imageID,
	setVulnerabilities,
	setCleared,
	setHasMore,
	setLoadMoreError,
	setIsLoading,
	onError
}: {
	client: ArcaneClient;
	live: VulnerabilitiesLive;
	environmentID: EnvironmentID;
	imageID: string;
	setVulnerabilities: (vulnerabilities: VulnerabilityRecord[]) => void;
	setCleared: (cleared: boolean) => void;
	setHasMore: (hasMore: boolean) => void;
	setLoadMoreError: (error: string | undefined) => void;
	setIsLoading: (isLoading: boolean) => void;
	onError: (message: string) => void;
}) {
	const page = live.page;
	const generation = live.generation;
	const isCurrent = () => live.generation === generation;
	let failed = false;
	try {
		const response = await client.vulnerabilities.listForImage({
			envID: environmentID,
			imageId: imageID,
			query: { start: (page - 1) * pageSize, limit: pageSize },
			severity: severityQuery(live.selectedSeverities)
		});
		if (!isCurrent()) return false;
		const items = response.data.map(vulnerabilityRecord);
		const next = page === 1 ? items : [...live.vulnerabilities, ...items];
		live.vulnerabilities = next;
		setVulnerabilities(next);
		setCleared(false);
		const more = page * pageSize < response.pagination.totalItems;
		live.hasMore = more;
		setHasMore(more);
	} catch (error) {
		if (isCurrent()) {
			failed = true;
			if (page > 1) setLoadMoreError(friendlyErrorMessage(error));
			else onError(friendlyErrorMessage(error));
		}
	} finally {
		if (isCurrent()) {
			live.isLoading = false;
			setIsLoading(false);
		}
	}
	return failed;
}

async function runImageScan(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	imageID: string,
	reload: () => Promise<void>
) {
	try {
		await client.vulnerabilities.scanImage({ envID: environmentID, imageId: imageID });
		await reload();
		const finished = await waitForScanToFinish(client, environmentID, imageID);
		await reload();
		if (finished?.status === 'failed') {
			showToast(Toasts.error(finished.error ?? 'Scan failed'));
		} else if (finished) {
			showToast(Toasts.success('Scan complete'));
		}
	} catch (error) {
		showToast(Toasts.error(friendlyErrorMessage(error)));
	}
}

export function useImageVulnerabilities({
	imageID,
	imageDisplayName,
	environmentID
}: ImageVulnerabilitiesProps) {
	const nav = useSecurityNavigation();
	const currentUser = useClientManager((s) => s.currentUser);
	useClientManager((s) => s.accessGeneration);
	const isAdmin = currentUser ? User.isAdmin(currentUser) : false;

	const [loadMoreError, setLoadMoreError] = useState<string>();
	const [status, setStatus] = useState<ScannerStatus>();
	const [summary, setSummary] = useState<ScanSummary>();
	const [vulnerabilities, setVulnerabilities] = useState<VulnerabilityRecord[]>([]);
	const [ignoredById, setIgnoredById] = useState<Record<string, IgnoredVulnerability>>({});
	const [selectedSeverities, setSelectedSeverities] = useState<VulnerabilitySeverity[]>([]);
	const [showIgnored, setShowIgnored] = useState(false);
	const [isLoading, setIsLoading] = useState(false);
	const [isScanning, setIsScanning] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [cleared, setCleared] = useState(false);

	const live = useRef({
		generation: 0,
		page: 1,
		isLoading: false,
		hasMore: false,
		selectedSeverities: [] as VulnerabilitySeverity[],
		vulnerabilities: [] as VulnerabilityRecord[]
	});

	const displayedVulnerabilities = useMemo(
		() =>
			cleared
				? []
				: vulnerabilities.filter((v) => showIgnored || ignoredById[ignoreKey(v)] === undefined),
		[cleared, vulnerabilities, ignoredById, showIgnored]
	);

	const showError = (message: string) => showToast(Toasts.error(message));

	const loadStatus = async () => {
		const client = useClientManager.getState().client;
		if (!client) return undefined;
		let next: ScannerStatus;
		try {
			const result = await client.vulnerabilities.scannerStatus({ envID: environmentID });
			next = { available: result.available, version: result.version };
		} catch {
			next = { available: false };
		}
		setStatus(next);
		return next;
	};

	const loadSummary = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const generation = live.current.generation;
		const next = await client.vulnerabilities
			.scanSummary({ envID: environmentID, imageId: imageID })
			.then(scanSummary, () => undefined);
		if (live.current.generation === generation) setSummary(next);
	};

	const loadVulnerabilities = async () => {
		const client = useClientManager.getState().client;
		if (!client) return false;
		setLoadMoreError(undefined);
		live.current.isLoading = true;
		setIsLoading(true);
		return loadVulnerabilityPage({
			client,
			live: live.current,
			environmentID,
			imageID,
			setVulnerabilities,
			setCleared,
			setHasMore,
			setLoadMoreError,
			setIsLoading,
			onError: showError
		});
	};

	const reload = async () => {
		live.current.generation += 1;
		live.current.isLoading = false;
		live.current.page = 1;
		setCleared(true);
		await loadSummary();
		await loadVulnerabilities();
	};

	const initialLoad = async () => {
		const next = await loadStatus();
		if (next?.available === true) await reload();
	};

	const loadMore = async () => {
		if (!live.current.hasMore || live.current.isLoading) return;
		live.current.page += 1;
		const generation = live.current.generation;
		const failed = await loadVulnerabilities();
		if (failed && live.current.generation === generation) live.current.page -= 1;
	};

	const startInitialLoad = useEffectEvent(() => {
		void initialLoad();
	});

	useEffect(() => {
		startInitialLoad();
	}, []);

	const toggleSeverity = (severity: VulnerabilitySeverity) => {
		const current = live.current.selectedSeverities;
		const next = current.includes(severity)
			? current.filter((s) => s !== severity)
			: [...current, severity];
		live.current.selectedSeverities = next;
		setSelectedSeverities(next);
		void reload();
	};

	const runScan = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsScanning(true);
		await withCleanup(
			() => runImageScan(client, environmentID, imageID, reload),
			() => setIsScanning(false)
		);
	};

	const unignore = async (ignoreId: string, key: string) => {
		const client = useClientManager.getState().client;
		if (!client) return;
		try {
			await client.vulnerabilities.unignore({ envID: environmentID, ignoreId });
			setIgnoredById((current) => withoutKey(current, key));
			setCleared(false);
			showToast(Toasts.success('Vulnerability unignored'));
		} catch (error) {
			showError(friendlyErrorMessage(error));
		}
	};

	const requestIgnore = (vulnerability: VulnerabilityRecord) => {
		const key = ignoreKey(vulnerability);
		nav.openIgnore({
			vulnerability,
			imageID,
			environmentID,
			onIgnored: (record) => {
				setIgnoredById((current) => ({ ...current, [key]: record }));
				setCleared(false);
			}
		});
	};

	const ignoreInfo = (vulnerability: VulnerabilityRecord): IgnoredVulnerability | undefined =>
		ignoredById[ignoreKey(vulnerability)];

	const hasPatchPermission = useClientManager(() => hasPermission('images:patch', environmentID));
	const canPatch = hasPatchPermission;

	const emptyState =
		summary === undefined
			? { title: 'Not Scanned', systemImage: 'shield', description: 'Run a scan to see results.' }
			: selectedSeverities.length > 0 || vulnerabilities.length > 0
				? {
						title: 'No Results',
						systemImage: 'line.3.horizontal.decrease.circle',
						description: 'Nothing matches the current filter.'
					}
				: { title: 'No Vulnerabilities', systemImage: 'checkmark.shield', description: undefined };
	const scanButtonTitle = isScanning
		? 'Scanning…'
		: summary === undefined
			? 'Scan now'
			: 'Re-scan now';

	return {
		imageID,
		imageDisplayName,
		environmentID,
		isAdmin,
		emptyState,
		scanButtonTitle,
		status,
		summary,
		displayedVulnerabilities,
		selectedSeverities,
		showIgnored,
		toggleShowIgnored: () => {
			setShowIgnored((value) => !value);
			setCleared(false);
		},
		isLoading,
		isScanning,
		hasMore,
		loadMoreError,
		canPatch,
		ignoreInfo,
		toggleSeverity,
		initialLoad,
		reload,
		loadMore,
		runScan,
		requestIgnore,
		unignore: (vulnerability: VulnerabilityRecord) => {
			const ignore = ignoreInfo(vulnerability);
			if (ignore) void unignore(ignore.id, ignoreKey(vulnerability));
		},
		openDetail: (record: VulnerabilityRecord) =>
			nav.openVulnerabilityDetail({ record, ignoreInfo: ignoreInfo(record) }),
		openPatch: () => nav.openPatch(environmentID, imageID, imageDisplayName)
	};
}

export type ImageVulnerabilitiesModel = ReturnType<typeof useImageVulnerabilities>;
