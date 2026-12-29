import type { File } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { nextInstanceKey, withCleanup } from '@/core/with-cleanup';
import { removeItem } from '@/features/volumes/volume-support';
import type { EnvironmentID } from '@/sdk/client/environment';
import { resourcePage } from '@/core/networking/pagination-loader';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import { ItemEnvironment } from '@/sdk/pagination/PaginatedResponse';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { EnvironmentVulnerabilitySummary } from '@/sdk/models/vulnerability/Vulnerability';
import type { VulnerabilityRiskOverview } from '@/sdk/types/VulnerabilityRiskOverview';
import { useClientManager } from '@/stores/client-manager';
import {
	useEnvironmentPagedList,
	type EnvironmentFetch,
	type EnvironmentItem
} from '@/stores/environment-paged-list';
import {
	environmentDisplayName,
	useEnvironmentsStore,
	type ListEnvironment
} from '@/stores/environments-store';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import type { ScrollableTabOption } from '@/ui/components/scrollable-tab-bar.types';
import { showToast, Toasts } from '@/ui/toast';

import {
	securityFilterSnapshot,
	useSecurityFilter,
	useSecurityFilterStore,
	type SecurityFilterState
} from './security-filter-store';
import { useSecurityNavigation } from './security-routes';
import { exportVulnerabilities } from './vulnerability-export';
import {
	severityQuery,
	vulnerabilityFinding,
	type VulnerabilityFinding,
	type VulnerabilitySeverity
} from './vulnerability-model';

const pageSize = 50;

export type SecuritySection = 'overview' | 'findings';

export type FindingItem = EnvironmentItem<VulnerabilityFinding>;

export type AllVulnerabilitiesProps = {
	environmentID: EnvironmentID;
	allEnvironments?: boolean;
};

const enabledEnvironmentsOf = (environments: Environment[]) =>
	environments
		.filter((e) => e.enabled)
		.sort((a, b) =>
			environmentDisplayName(a).localeCompare(environmentDisplayName(b), undefined, {
				numeric: true
			})
		);

export function useAllVulnerabilities({
	environmentID,
	allEnvironments = false
}: AllVulnerabilitiesProps) {
	const nav = useSecurityNavigation();
	const accent = useAccentColor();
	useClientManager((s) => s.accessGeneration);
	const can = usePermissionCheck();
	const storeEnvironments = useEnvironmentsStore((s) => s.environments);
	const enabledEnvironments = enabledEnvironmentsOf(storeEnvironments);

	const [listKey] = useState(() => nextInstanceKey('security'));
	const filter = useSecurityFilter(listKey);
	const updateFilter = useSecurityFilterStore((s) => s.update);
	useEffect(() => () => useSecurityFilterStore.getState().remove(listKey), [listKey]);

	const [list, snapshot] = useEnvironmentPagedList<VulnerabilityFinding>(pageSize);
	const items = snapshot.items;

	const [overview, setOverview] = useState<VulnerabilityRiskOverview>();
	const [overviewError, setOverviewError] = useState<string>();
	const [isOverviewLoading, setIsOverviewLoading] = useState(true);
	const [summary, setSummary] = useState<EnvironmentVulnerabilitySummary>();
	const [exportFile, setExportFile] = useState<File>();
	const exportURI = exportFile?.uri;
	const exportController = useRef<AbortController | undefined>(undefined);
	useEffect(() => () => exportController.current?.abort(), []);
	useEffect(() => () => removeItem(exportFile), [exportFile]);
	const [isExporting, setIsExporting] = useState(false);
	const [focusedVulnerabilityID, setFocusedVulnerabilityIDState] = useState<string>();
	const [selectedSection, setSelectedSection] = useState<SecuritySection>('overview');
	const [chosenEnvironmentID, setChosenEnvironmentIDState] = useState<EnvironmentID>();
	const [cleared, setCleared] = useState(false);

	const live = useRef({
		focusedVulnerabilityID: undefined as string | undefined,
		chosenEnvironmentID: undefined as EnvironmentID | undefined
	});
	const setFocusedVulnerabilityID = (id: string | undefined) => {
		live.current.focusedVulnerabilityID = id;
		setFocusedVulnerabilityIDState(id);
	};
	const currentOverviewEnvironmentID = () =>
		allEnvironments ? (live.current.chosenEnvironmentID ?? environmentID) : environmentID;
	const overviewEnvironmentID = allEnvironments
		? (chosenEnvironmentID ?? environmentID)
		: environmentID;

	const listEnvironments: ListEnvironment[] = allEnvironments
		? snapshot.environments
		: [{ id: environmentID }];

	const filterCount =
		filter.selectedSeverities.length +
		(filter.selectedImage === undefined ? 0 : 1) +
		(filter.onlyFixAvailable ? 1 : 0);

	const displayedItems = useMemo(() => (cleared ? [] : items), [cleared, items]);

	const showError = (message: string) => showToast(Toasts.error(message));

	const findingsPage = (): EnvironmentFetch<VulnerabilityFinding> | undefined => {
		const client = useClientManager.getState().client;
		if (!client) return undefined;
		const search = live.current.focusedVulnerabilityID;
		const current = securityFilterSnapshot(listKey);
		const severity = severityQuery(current.selectedSeverities);
		const imageName = current.selectedImage;
		const fixAvailable = current.onlyFixAvailable ? true : undefined;
		return async (envID, start, limit) => {
			const response = await client.vulnerabilities.listAll({
				envID,
				query: { search, start, limit },
				severity,
				imageName,
				fixAvailable
			});
			return {
				...resourcePage(response),
				items: response.data.map((item) => ItemEnvironment.carry(item, vulnerabilityFinding(item)))
			};
		};
	};

	const reload = async () => {
		const fetch = findingsPage();
		if (!fetch) return;
		const environments = await useEnvironmentsStore
			.getState()
			.listEnvironments(environmentID, allEnvironments);
		await list.reload(environments, fetch, { aggregates: true });
		setCleared(false);
		const error = list.getSnapshot().errorMessage;
		if (error !== undefined) showError(error);
	};

	const loadMore = () => list.loadMore();

	const loadOverview = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const target = currentOverviewEnvironmentID();
		try {
			const response = await client.vulnerabilities.riskOverview({ envID: target });
			if (target !== currentOverviewEnvironmentID()) return;
			setOverview(response);
			setOverviewError(undefined);
		} catch (error) {
			if (target !== currentOverviewEnvironmentID()) return;
			setOverview(undefined);
			setOverviewError(
				isArcaneError(error, 'notFound')
					? undefined
					: `Risk overview unavailable: ${friendlyErrorMessage(error)}`
			);
		}
	};

	const loadSummary = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const target = currentOverviewEnvironmentID();
		try {
			const response = await client.vulnerabilities.environmentSummary({ envID: target });
			if (target !== currentOverviewEnvironmentID()) return;
			setSummary(response);
		} catch {}
	};

	const loadOverviewSection = async () => {
		const target = currentOverviewEnvironmentID();
		await Promise.all([loadOverview(), loadSummary()]);
		if (target === currentOverviewEnvironmentID()) setIsOverviewLoading(false);
	};

	const loadImageOptions = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		const environments = await useEnvironmentsStore
			.getState()
			.listEnvironments(environmentID, allEnvironments);
		const severity = severityQuery(securityFilterSnapshot(listKey).selectedSeverities);
		const results = await Promise.all(
			environments.map((environment) =>
				client.vulnerabilities
					.imageOptions({ envID: environment.id, severity })
					.catch(() => undefined)
			)
		);
		const options = results.filter((result): result is string[] => result !== undefined);
		const imageOptions =
			environments.length === 1
				? (options[0] ?? [])
				: [...new Set(options.flat())].sort((a, b) =>
						a.localeCompare(b, undefined, { numeric: true })
					);
		updateFilter(listKey, { imageOptions });
	};

	const loadInitial = async () => {
		await Promise.all([loadOverviewSection(), loadImageOptions(), reload()]);
	};

	const clearItems = () => {
		list.updateItems(() => []);
		setCleared(true);
	};

	const startInitialLoad = useEffectEvent(() => {
		void loadInitial();
	});

	useEffect(() => {
		startInitialLoad();
	}, []);

	const doneRevision = filter.doneRevision;
	const lastDone = useRef(doneRevision);
	const reloadAfterDone = useEffectEvent(() => {
		void reload();
	});
	useEffect(() => {
		if (lastDone.current === doneRevision) return;
		lastDone.current = doneRevision;
		reloadAfterDone();
	}, [doneRevision]);

	const selectOverviewEnvironment = (id: EnvironmentID) => {
		if (id === currentOverviewEnvironmentID()) return;
		live.current.chosenEnvironmentID = id;
		setChosenEnvironmentIDState(id);
		setOverview(undefined);
		setOverviewError(undefined);
		setSummary(undefined);
		setIsOverviewLoading(true);
		void loadOverviewSection();
	};

	const showFindings = (
		filters: Partial<Pick<SecurityFilterState, 'selectedSeverities' | 'onlyFixAvailable'>> = {},
		vulnerabilityID?: string
	) => {
		updateFilter(listKey, {
			selectedSeverities: [],
			selectedImage: undefined,
			onlyFixAvailable: false,
			...filters
		});
		setFocusedVulnerabilityID(vulnerabilityID);
		clearItems();
		setSelectedSection('findings');
		void reload();
	};

	const clearFocus = () => {
		setFocusedVulnerabilityID(undefined);
		clearItems();
		void reload();
	};

	const exportCSV = async (targetEnvironmentID: EnvironmentID) => {
		const client = useClientManager.getState().client;
		if (!client || exportController.current) return;
		const controller = new AbortController();
		exportController.current = controller;
		setIsExporting(true);
		await withCleanup(
			async () => {
				try {
					const file = await exportVulnerabilities(
						client,
						targetEnvironmentID,
						securityFilterSnapshot(listKey),
						live.current.focusedVulnerabilityID,
						controller.signal
					);
					setExportFile(file);
					showToast(Toasts.success('Vulnerabilities exported'));
				} catch (error) {
					if (!controller.signal.aborted) showError(friendlyErrorMessage(error));
				}
			},
			() => {
				exportController.current = undefined;
				setIsExporting(false);
			}
		);
	};

	const shareExport = () => {
		if (exportURI === undefined) return;
		void Sharing.shareAsync(exportURI, {
			mimeType: 'text/csv',
			UTI: 'public.comma-separated-values-text'
		}).catch((error: unknown) => showError(friendlyErrorMessage(error)));
	};

	const sectionOptions: ScrollableTabOption<SecuritySection>[] = [
		{ value: 'overview', title: 'Overview', systemImage: 'shield.lefthalf.filled', tint: accent },
		{ value: 'findings', title: 'Findings', systemImage: 'list.bullet', tint: systemColors.orange }
	];

	const patchEnvironments = listEnvironments.filter((environment) =>
		can('vulnerabilities:read', environment.id)
	);
	const patchesShownAgent = !allEnvironments || selectedSection === 'overview';
	const exportEnvironments = listEnvironments.filter((environment) =>
		items.some((item) => item.environmentID === environment.id)
	);
	const toolbar = {
		showsPatchEnvironmentAction: !patchesShownAgent,
		showsPatchLink: patchesShownAgent && can('vulnerabilities:read', overviewEnvironmentID),
		showsOverviewEnvironmentPicker: allEnvironments && selectedSection === 'overview',
		showsFindingsActions: selectedSection === 'findings',
		exportDisabled: isExporting || items.length === 0
	};

	return {
		environmentID,
		allEnvironments,
		snapshot,
		overview,
		overviewError,
		isOverviewLoading,
		summary,
		overviewEnvironmentID,
		enabledEnvironments,
		displayedItems,
		focusedVulnerabilityID,
		exportURI,
		selectedSection,
		setSelectedSection,
		sectionOptions,
		filterCount,
		toolbar,
		patchEnvironments,
		exportEnvironments,
		refresh: loadInitial,
		reload: () => void reload(),
		loadMore: () => void loadMore(),
		selectOverviewEnvironment,
		retryOverview: () => void loadOverviewSection(),
		showAllFindings: () => showFindings(),
		showSeverity: (severity: VulnerabilitySeverity) =>
			showFindings({ selectedSeverities: [severity] }),
		showFixable: () => showFindings({ onlyFixAvailable: true }),
		showVulnerability: (id: string) => showFindings({}, id),
		clearFocus,
		exportCSV: (id: EnvironmentID) => void exportCSV(id),
		shareExport,
		openFilter: () => nav.openFilter(listKey),
		openPatchTargets: (id: EnvironmentID) => nav.openPatchTargets(id),
		openFinding: (item: FindingItem) => nav.openFindingDetail(item.value),
		openPatchPriority: () => {
			if (overview) nav.openPatchPriority(overviewEnvironmentID, overview);
		},
		openImageVulnerabilities: (imageID: string, imageName: string) =>
			nav.openImageVulnerabilities(overviewEnvironmentID, imageID, imageName)
	};
}

export type AllVulnerabilitiesModel = ReturnType<typeof useAllVulnerabilities>;
