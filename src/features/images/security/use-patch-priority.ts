import { useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState } from 'react';

import { formatDate } from '@/core/date-formatting';
import { friendlyErrorMessage } from '@/core/errors';
import type { EnvironmentID } from '@/sdk/client/environment';
import type { VulnerabilityRiskOverview } from '@/sdk/types/VulnerabilityRiskOverview';
import { useClientManager } from '@/stores/client-manager';
import type { ChartPoint } from '@/ui/charts/chart-math';

import {
	overviewPresentation,
	riskBandForScore,
	trendLine,
	trendStats,
	weekComparison,
	type TrendRange
} from './security-overview-logic';
import { overviewPayloads } from './security-routes';
import { capitalized } from './vulnerability-model';

type LoadResult = { overview: VulnerabilityRiskOverview } | { error: string } | undefined;

async function loadOverview(envID: EnvironmentID): Promise<LoadResult> {
	const client = useClientManager.getState().client;
	if (!client) return undefined;
	return client.vulnerabilities.riskOverview({ envID }).then(
		(overview) => ({ overview }),
		(error: unknown) => ({ error: friendlyErrorMessage(error) })
	);
}

export function usePatchPriority() {
	const params = useLocalSearchParams<{ envID?: string; token?: string }>();
	const activeEnvironmentID = useClientManager((s) => s.activeEnvironmentID);
	const environmentID = params.envID ?? activeEnvironmentID;
	const shared = overviewPayloads.usePayload(params.token);
	const [overview, setOverview] = useState(shared);
	const [error, setError] = useState<string>();
	const [days, setDays] = useState<TrendRange>(30);
	const [scrubbed, setScrubbed] = useState<ChartPoint>();

	const refresh = async () => {
		const result = await loadOverview(environmentID);
		if (!result) return;
		if ('error' in result) {
			setError(result.error);
			return;
		}
		setOverview(result.overview);
		setError(undefined);
	};

	const loadMissing = useEffectEvent(() => {
		if (!overview) void refresh();
	});
	useEffect(() => {
		loadMissing();
	}, []);

	const points = overview ? trendLine(overview, days) : [];
	const presentation = overview ? overviewPresentation(overview) : undefined;
	const isUnavailable = scrubbed === undefined && presentation?.scoreUnavailable === true;
	const score = scrubbed?.value ?? overview?.riskScore ?? 0;
	return {
		overview,
		error,
		refresh,
		days,
		setDays: (next: TrendRange) => {
			setScrubbed(undefined);
			setDays(next);
		},
		points,
		stats: trendStats(points),
		comparison: overview ? weekComparison(overview) : [],
		setScrubbed,
		headline: {
			amount: isUnavailable ? '–' : String(score),
			band: isUnavailable ? 'Unavailable' : capitalized(riskBandForScore(score)),
			date: scrubbed ? formatDate(new Date(scrubbed.timestamp), 'abbreviated', 'omitted') : 'Today'
		}
	};
}

export type PatchPriorityModel = ReturnType<typeof usePatchPriority>;
