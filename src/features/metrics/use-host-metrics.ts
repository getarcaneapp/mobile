import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { usePermission } from '@/core/auth/permissions';
import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import {
	HostTemperatures,
	type HostDiskUsage,
	type MetricsRange
} from '@/sdk/models/metrics/Metrics';
import { Permission } from '@/sdk/models/role/Permission';
import { useClientManager } from '@/stores/client-manager';

import {
	diskRows,
	hasHistory,
	hostMetricCharts,
	projectMetricCharts,
	type MetricsChart,
	type HostMetricsView,
	isUnsupportedMetricsError,
	metricsRangeTitle,
	temperatureRows
} from './host-metrics-logic';

const refreshIntervalMs = 60_000;

type History = {
	enabled: boolean;
	pointCount: number;
	charts: MetricsChart[];
	disks?: HostDiskUsage[];
};
type LoadResult =
	| { kind: 'loaded'; history: History }
	| { kind: 'unsupported' }
	| { kind: 'failed'; message: string }
	| { kind: 'cancelled' };

async function fetchMetrics(
	client: ArcaneClient,
	environmentID: EnvironmentID,
	range: MetricsRange,
	view: HostMetricsView,
	projectId?: string
): Promise<LoadResult> {
	try {
		const args = { envID: environmentID, range };
		if (projectId !== undefined) {
			const { enabled, points } = await client.metrics.project({ ...args, projectId });
			return {
				kind: 'loaded',
				history: { enabled, pointCount: points.length, charts: projectMetricCharts(points) }
			};
		}
		const { enabled, points, disks } = await client.metrics.host(args);
		return {
			kind: 'loaded',
			history: {
				enabled,
				pointCount: points.length,
				charts: hostMetricCharts(points, view),
				disks: view === 'detail' ? disks : undefined
			}
		};
	} catch (error) {
		if (isCancellation(error)) return { kind: 'cancelled' };
		if (isUnsupportedMetricsError(error)) return { kind: 'unsupported' };
		return { kind: 'failed', message: friendlyErrorMessage(error) };
	}
}

async function fetchTemperatures(
	client: ArcaneClient,
	environmentID: EnvironmentID
): Promise<HostTemperatures | undefined> {
	try {
		const value = await client.metrics.temperatures({ envID: environmentID });
		return HostTemperatures.isEmpty(value) ? undefined : value;
	} catch {
		return undefined;
	}
}

export function useMetricsAvailable(environmentID: EnvironmentID, projectId?: string): boolean {
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const canRead = usePermission(
		projectId === undefined ? Permission.System.read : Permission.Projects.read,
		environmentID
	);
	return isV3 && canRead;
}

function useMetrics(
	environmentID: EnvironmentID,
	range: MetricsRange,
	view: HostMetricsView,
	projectId?: string
) {
	const client = useClientManager((s) => s.client);
	const available = useMetricsAvailable(environmentID, projectId);
	const [history, setHistory] = useState<History>();
	const [loadedRange, setLoadedRange] = useState<MetricsRange>();
	const [unsupported, setUnsupported] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [isLoading, setIsLoading] = useState(false);
	const generation = useRef(0);

	const load = useCallback(async () => {
		if (!client || !available || unsupported) return;
		generation.current += 1;
		const run = generation.current;
		setIsLoading(true);
		const result = await fetchMetrics(client, environmentID, range, view, projectId);
		if (run !== generation.current) return;
		setIsLoading(false);
		switch (result.kind) {
			case 'loaded':
				setHistory(result.history);
				setLoadedRange(range);
				setUnsupported(false);
				setErrorMessage(undefined);
				break;
			case 'unsupported':
				setUnsupported(true);
				setErrorMessage(undefined);
				break;
			case 'failed':
				setErrorMessage(result.message);
				break;
			case 'cancelled':
				break;
		}
	}, [client, available, unsupported, environmentID, range, view, projectId]);

	useFocusEffect(
		useCallback(() => {
			void load();
			const timer = setInterval(() => void load(), refreshIntervalMs);
			return () => {
				clearInterval(timer);
				generation.current += 1;
			};
		}, [load])
	);

	return {
		available: available && !unsupported,
		history,
		loadedRange,
		hasHistory: hasHistory(history),
		isLoading,
		errorMessage,
		reload: load
	};
}

export function useHostTemperatures(environmentID: EnvironmentID, enabled: boolean) {
	const client = useClientManager((s) => s.client);
	const available = useMetricsAvailable(environmentID);
	const [temperatures, setTemperatures] = useState<HostTemperatures>();
	const generation = useRef(0);

	const load = useCallback(async () => {
		if (!client || !available || !enabled) return;
		generation.current += 1;
		const run = generation.current;
		const value = await fetchTemperatures(client, environmentID);
		if (run === generation.current) setTemperatures(value);
	}, [client, available, enabled, environmentID]);

	useEffect(() => {
		void load();
	}, [load]);

	return { temperatures, reload: load };
}

export type ProjectMetricsTarget = { environmentID: string; projectID: string };
export function useHostMetricsScreen(project?: ProjectMetricsTarget) {
	const { id: envID = '0', name } = useLocalSearchParams<{ id?: string; name?: string }>();
	const [range, setRange] = useState<MetricsRange>('1h');
	const metrics = useMetrics(project?.environmentID ?? envID, range, 'detail', project?.projectID);
	const charts = metrics.history?.charts ?? [];
	const disks = useMemo(() => diskRows(metrics.history?.disks), [metrics.history?.disks]);
	return {
		environmentID: project?.environmentID ?? envID,
		title: name ? `${name} Metrics` : 'Metrics',
		range,
		setRange,
		rangeTitle: metricsRangeTitle[metrics.loadedRange ?? range],
		...metrics,
		isEmpty: metrics.history?.pointCount === 0,
		isDisabled: metrics.history !== undefined && !metrics.history.enabled,
		charts,
		disks: disks.length > 1 ? disks : []
	};
}

export type HostMetricsScreenModel = ReturnType<typeof useHostMetricsScreen>;

export function useHostMetricsSummary(environmentID: EnvironmentID) {
	const metrics = useMetrics(environmentID, '1h', 'summary');
	const { temperatures } = useHostTemperatures(environmentID, metrics.available);
	const usage = metrics.history?.charts ?? [];
	const temperatureList = temperatureRows(temperatures);
	const showsChart =
		metrics.available && metrics.hasHistory && (metrics.history?.pointCount ?? 0) > 1;
	return {
		isVisible: metrics.available && (showsChart || temperatureList.length > 0),
		showsChart,
		usage,
		temperatures: temperatureList
	};
}

export type HostMetricsSummaryModel = ReturnType<typeof useHostMetricsSummary>;
