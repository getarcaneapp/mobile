import { useEffect, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { ResponseCache } from '@/core/networking/response-cache';
import { withCleanup } from '@/core/with-cleanup';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { Permission } from '@/sdk/models/role/Permission';
import type { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { SystemStats } from '@/sdk/models/system/SystemStats';
import { useClientManager } from '@/stores/client-manager';
import { SystemStatsDisplay } from '@/stores/dashboard-stream-logic';
import { useDashboardEnvironmentState } from '@/stores/dashboard-stream-store';
import { useEnvironmentColorStore } from '@/stores/environment-color-store';
import { systemColors } from '@/theme/colors';
import { useImageUpdateCountStore } from '@/stores/image-update-count-store';
import { useStatsSeries } from '@/stores/system-stats-history-store';
import { showToast, Toasts } from '@/ui/toast';

import {
	formatTemperature,
	primaryTemperature,
	temperatureLevel,
	temperatureLevelTint
} from '@/features/metrics/host-metrics-logic';

import {
	actionCount,
	actionCountText,
	environmentRowCounts,
	environmentRowSubtitle,
	environmentStatusTint,
	loadedSnapshot,
	memoryPercentFor
} from './dashboard-logic';
import type { AgentCardFieldID } from './agent-card-fields';

export const revealedEnvironmentIDs = new Set<string>();

export function activateEnvironment(environment: Environment) {
	useClientManager
		.getState()
		.setActiveEnvironment(environment.id, environment.name ?? environment.id);
}

export function environmentGauges(stats: SystemStats | undefined, dockerInfo?: DockerInfo) {
	const temperature = primaryTemperature(stats);
	return {
		cpuPercent: stats ? SystemStatsDisplay.cpuPercent(stats) : undefined,
		memoryPercent: memoryPercentFor(stats, dockerInfo),
		diskPercent: SystemStatsDisplay.diskPercent(stats),
		temperature: temperature
			? {
					percent: Math.min(Math.max(temperature.value, 0), 100),
					text: formatTemperature(temperature.value),
					tint: temperatureLevelTint[temperatureLevel(temperature.value)],
					accessibilityLabel: `${temperature.title} temperature`
				}
			: undefined
	};
}

export function useEnvironmentRow(
	environment: Environment,
	dockerInfo: DockerInfo | undefined,
	onRefresh: (environmentID: string) => Promise<void>
) {
	const streamState = useDashboardEnvironmentState(environment.id);
	const series = useStatsSeries(environment.id);
	const serverURL = useClientManager((s) => s.serverURL);
	const colorHex = useEnvironmentColorStore((s) => s.hex(serverURL, environment.id));
	const [isSyncing, setIsSyncing] = useState(false);
	const [upgradeCheck, setUpgradeCheck] = useState<{
		client: ArcaneClient;
		environmentID: string;
		canUpgrade: boolean;
	}>();
	const canPrune = usePermission(Permission.System.prune, environment.id);
	const mayUpgrade = usePermission(Permission.System.upgrade, environment.id);
	const client = useClientManager((s) => s.client);
	const userID = useClientManager((s) => s.currentUser?.id);
	const imageUpdateCount = useImageUpdateCountStore((s) => s.count(environment.id, client, userID));

	const snapshot = loadedSnapshot(streamState);
	const stats = series?.latest;
	const actionItems = snapshot?.actionItems;
	const updateAvailable = snapshot?.versionInfo?.updateAvailable === true;

	useEffect(() => {
		if (!updateAvailable || !mayUpgrade || !client) return;
		let cancelled = false;
		const store = (canUpgrade: boolean) => {
			if (!cancelled) setUpgradeCheck({ client, environmentID: environment.id, canUpgrade });
		};
		client.system
			.checkUpgrade({ envID: environment.id })
			.then((result) => store(result.canUpgrade))
			.catch(() => store(false));
		return () => {
			cancelled = true;
		};
	}, [updateAvailable, mayUpgrade, client, environment.id]);
	const canUpgrade =
		updateAvailable &&
		mayUpgrade &&
		upgradeCheck !== undefined &&
		upgradeCheck.client === client &&
		upgradeCheck.environmentID === environment.id &&
		upgradeCheck.canUpgrade;

	const sync = async () => {
		const client = useClientManager.getState().client;
		if (!client) return;
		setIsSyncing(true);
		await withCleanup(
			async () => {
				try {
					await client.environments.sync({ id: environment.id });
					ResponseCache.invalidateEnvironment(environment.id);
					await onRefresh(environment.id);
					showToast(Toasts.success('Agent synced'));
				} catch {
					showToast(Toasts.error('Sync failed'));
				}
			},
			() => setIsSyncing(false)
		);
	};

	const counts = environmentRowCounts(streamState, dockerInfo);
	const vulnerabilities = actionCount(actionItems, 'actionable_vulnerabilities');
	return {
		streamState,
		colorHex,
		isSyncing,
		canUpgrade,
		canPrune,
		sync,
		subtitle: environmentRowSubtitle(streamState, dockerInfo),
		statusTint: environmentStatusTint(streamState, dockerInfo),
		streamError: streamState?.streamError === true,
		updatesText:
			imageUpdateCount !== undefined
				? String(imageUpdateCount)
				: actionCountText(actionItems, 'image_updates'),
		containersText: `${counts.running}/${counts.total}`,
		imagesText: String(counts.images),
		vulnerabilitiesText: actionCountText(actionItems, 'actionable_vulnerabilities'),
		vulnerabilities,
		...environmentGauges(stats, dockerInfo)
	};
}

export type RingGaugeSpec = {
	title: string;
	percent: number | undefined;
	tint: string;
	valueText?: string;
	spokenLabel?: string;
	spokenValue?: string;
};

export function ringGauges(
	row: ReturnType<typeof environmentGauges>,
	isVisible: (id: AgentCardFieldID) => boolean
): RingGaugeSpec[] {
	const gauges: RingGaugeSpec[] = [];
	if (isVisible('cpu'))
		gauges.push({ title: 'CPU', percent: row.cpuPercent, tint: systemColors.blue });
	if (isVisible('memory'))
		gauges.push({ title: 'Memory', percent: row.memoryPercent, tint: systemColors.purple });
	if (isVisible('disk'))
		gauges.push({ title: 'Disk', percent: row.diskPercent, tint: systemColors.teal });
	if (row.temperature && isVisible('temperature'))
		gauges.push({
			title: 'Temp',
			percent: row.temperature.percent,
			tint: systemColors[row.temperature.tint],
			valueText: row.temperature.text,
			spokenLabel: row.temperature.accessibilityLabel,
			spokenValue: row.temperature.text
		});
	return gauges;
}

export const ringValueText = (percent: number | undefined) =>
	percent === undefined ? '—' : `${Math.round(percent)}%`;
