import { useShallow } from 'zustand/react/shallow';

import {
	overviewPresentation,
	riskDomain,
	trendLine
} from '@/features/images/security/security-overview-logic';
import { useDashboardOverviewStore } from '@/stores/dashboard-overview-store';
import { useDashboardStreamStore } from '@/stores/dashboard-stream-store';
import { useSystemStatsHistoryStore } from '@/stores/system-stats-history-store';
import { systemColors } from '@/theme/colors';

import {
	containersGlance,
	containerTotals,
	cpuGlance,
	diskGlance,
	imagesGlance,
	imageTotals,
	loadingGlance,
	memoryGlance,
	messageGlance,
	networkGlance,
	projectsGlance,
	projectTotals,
	reclaimableGlance,
	temperatureGlance,
	vulnerabilitiesGlance,
	type GlanceWidget,
	type LiveAgent
} from './dashboard-glance';
import { displayName } from './dashboard-logic';
import {
	useReclaimable,
	type AllEnvironmentsDashboardModel
} from './use-all-environments-dashboard';

type Model = AllEnvironmentsDashboardModel;

export function useContainerTotals(model: Model) {
	return useDashboardStreamStore(
		useShallow((s) => containerTotals(s.statesByEnvironmentID, model.environmentIDs))
	);
}

export function useContainersGlance(model: Model): GlanceWidget {
	return containersGlance(useContainerTotals(model), model.counts);
}

export function useProjectsGlance(model: Model): GlanceWidget {
	return projectsGlance(
		useDashboardStreamStore(
			useShallow((s) => projectTotals(s.statesByEnvironmentID, model.environmentIDs))
		)
	);
}

export function useImagesGlance(model: Model): GlanceWidget {
	return imagesGlance(
		useDashboardStreamStore(
			useShallow((s) => imageTotals(s.statesByEnvironmentID, model.environmentIDs))
		)
	);
}

function useLiveAgents(model: Model): { agents: LiveAgent[]; failure?: GlanceWidget } {
	const { environments, colorFor } = model;
	const seriesList = useSystemStatsHistoryStore(
		useShallow((s) => environments.map((e) => s.seriesByEnvironmentID[e.id]))
	);
	const agents = environments.flatMap((environment, index): LiveAgent[] => {
		const series = seriesList[index];
		if (!series?.latest) return [];
		return [
			{
				id: environment.id,
				name: displayName(environment),
				tint: colorFor(environment, index),
				stats: series.latest,
				cpu: series.cpu,
				memory: series.memory,
				received: series.received,
				sent: series.sent
			}
		];
	});
	const error = seriesList.find((series) => series?.error !== undefined)?.error;
	return agents.length === 0 && error ? { agents, failure: messageGlance(error) } : { agents };
}

export function useCPUGlance(model: Model): GlanceWidget {
	const { agents, failure } = useLiveAgents(model);
	return failure ?? cpuGlance(agents, systemColors.blue);
}

export function useMemoryGlance(model: Model): GlanceWidget {
	const { agents, failure } = useLiveAgents(model);
	return failure ?? memoryGlance(agents, systemColors.purple);
}

export function useDiskGlance(model: Model): GlanceWidget {
	const { agents, failure } = useLiveAgents(model);
	return failure ?? diskGlance(agents, systemColors.orange);
}

export function useNetworkGlance(model: Model): GlanceWidget {
	const { agents, failure } = useLiveAgents(model);
	return (
		failure ?? networkGlance(agents, { received: systemColors.green, sent: systemColors.orange })
	);
}

export function useTemperatureGlance(model: Model): GlanceWidget {
	const { agents, failure } = useLiveAgents(model);
	return failure ?? temperatureGlance(agents, (name) => systemColors[name]);
}

function useRiskSection() {
	const risk = useDashboardOverviewStore((s) => s.risk);
	if (!risk.value && (risk.status === 'loading' || risk.status === 'idle'))
		return { placeholder: loadingGlance };
	if (!risk.value)
		return { placeholder: messageGlance(risk.status === 'failed' ? 'Unavailable' : 'No scan') };
	return { overview: risk.value };
}

export function useVulnerabilitiesGlance(): GlanceWidget {
	const { overview, placeholder } = useRiskSection();
	return placeholder ?? vulnerabilitiesGlance(overview);
}

export function useRiskTrendGlance(): GlanceWidget {
	const { overview, placeholder } = useRiskSection();
	if (!overview) return placeholder;
	const { scoreUnavailable, scoreTarget, scoreColor, bandLabel, accessibility } =
		overviewPresentation(overview);
	if (scoreUnavailable) return messageGlance('No scan');
	const points = trendLine(overview, 30);
	return {
		value: { amount: String(scoreTarget) },
		caption: bandLabel,
		...(points.length > 1
			? {
					chart: {
						lines: [{ id: 'risk', tint: scoreColor ?? systemColors.gray, points }],
						domain: riskDomain,
						label: accessibility
					}
				}
			: {})
	};
}

export function useReclaimableGlance(model: Model): GlanceWidget {
	const reclaimable = useReclaimable();
	if (reclaimable.loading) return loadingGlance;
	if (reclaimable.total === 0)
		return messageGlance(reclaimable.failed ? 'Unavailable' : 'Nothing to reclaim');
	return reclaimableGlance({
		...reclaimable,
		topEnvironments: reclaimable.topEnvironments.map(({ environmentID, bytes }) => ({
			id: environmentID,
			name: model.environmentName(environmentID) ?? environmentID,
			tint: model.environmentColor(environmentID),
			bytes
		}))
	});
}
