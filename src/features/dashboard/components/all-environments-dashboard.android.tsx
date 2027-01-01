import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import { activityStatusTint } from '@/features/activities/activity-display';
import { materialTint } from '@/features/activities/activity-material';
import { StatsText } from '@/features/containers/container-stats-frame';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { BusiestEntry } from '@/stores/busiest-containers-logic';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { LineChart } from '@/ui/charts/line-chart';
import { Meter } from '@/ui/charts/meter';
import { MetricRing } from '@/ui/charts/metric-ring';
import { Icon } from '@/ui/Icon';
import { useIsDark } from '@/ui/components/accessibility';
import { CachedAsyncImage } from '@/ui/components/cached-async-image';
import { EnvironmentLabel } from '@/ui/components/environment-label';
import { BigValue } from '@/ui/components/glance-card';
import { m3 } from '@/ui/components/material-colors';
import { CardEntranceView } from '@/ui/components/motion-views';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';

import { hostRowFields, type AgentCardFieldID } from '../agent-card-fields';
import {
	byteString,
	containerDisplayName,
	containerIconURL,
	containerIsRunning,
	displayName,
	percent0,
	ResourceMetricsText,
	usageDomain,
	usageWindowSeconds,
	type UsageMetric
} from '../dashboard-logic';
import {
	activityEnvironmentID,
	activityTime,
	activityTitle,
	filterActivityGroups,
	jobLabel,
	overviewListLimit,
	sortOverviewAttention,
	type ActivityFilter,
	type OverviewAttentionSeverity,
	type OverviewAttentionSort
} from '../dashboard-overview-logic';
import {
	DashboardWidget,
	type DashboardWidgetEntry,
	type DashboardWidgetID
} from '../dashboard-widgets';
import { useAgentCardFields } from '../use-agent-card-fields';
import {
	relativeNamed,
	useAllEnvironmentsDashboard,
	useBusiestCard,
	useHealthyStat,
	useHostDiskPercent,
	useOverviewAttention,
	useReclaimable,
	useRecentActivity,
	useRiskStat,
	useTopMemory,
	useTopNetwork,
	useUpcomingJobs,
	useUsageCard,
	type AllEnvironmentsDashboardModel
} from '../use-all-environments-dashboard';
import {
	useContainersGlance,
	useContainerTotals,
	useCPUGlance,
	useDiskGlance,
	useImagesGlance,
	useMemoryGlance,
	useNetworkGlance,
	useProjectsGlance,
	useReclaimableGlance,
	useRiskTrendGlance,
	useTemperatureGlance,
	useVulnerabilitiesGlance
} from '../use-dashboard-glance';
import { useEnvironmentCounts } from '../use-environment-counts';
import { AgentFieldsMenu } from './agent-fields-menu';
import type { AllEnvironmentsDashboardProps } from './all-environments-dashboard.types';
import { CustomPanel, CustomStatTile } from './custom-widget-card';
import { DashboardRowChevron } from './dashboard-parts';
import {
	Dot,
	GlancePanel,
	RowText,
	StatTile,
	TrailingCaption,
	WidgetCard,
	WidgetLoading,
	WidgetMessage,
	WidgetRows
} from './widget-card';

type WidgetProps = { model: AllEnvironmentsDashboardModel; props: AllEnvironmentsDashboardProps };

const info = DashboardWidget.info;

const agentLabel = (model: AllEnvironmentsDashboardModel, environmentID: string) => ({
	name: model.environmentName(environmentID),
	color: model.environmentColor(environmentID)
});

function Segmented<T extends string>({
	options,
	selection,
	onChange
}: {
	options: { label: string; value: T }[];
	selection: T;
	onChange: (v: T) => void;
}) {
	return (
		<View
			style={{
				flexDirection: 'row',
				borderWidth: 1,
				borderColor: m3.outline,
				borderRadius: 20,
				overflow: 'hidden',
				height: 36
			}}
		>
			{options.map((option, index) => {
				const selected = option.value === selection;
				return (
					<Pressable
						key={option.value}
						onPress={() => onChange(option.value)}
						accessibilityRole="button"
						accessibilityState={{ selected }}
						android_ripple={{ color: colors.separator as string }}
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 4,
							paddingHorizontal: 12,
							borderLeftWidth: index > 0 ? 1 : 0,
							borderLeftColor: m3.outline,
							backgroundColor: selected ? m3.secondaryContainer : 'transparent'
						}}
					>
						{selected ? <Icon name="checkmark" size={14} color={m3.onSecondaryContainer} /> : null}
						<Text
							style={[
								m3Type.labelLarge,
								{ color: selected ? m3.onSecondaryContainer : colors.label }
							]}
						>
							{option.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

function HostStat({
	title,
	value,
	meter
}: {
	title: string;
	value: string | undefined;
	meter?: { fraction: number | undefined; tint: string; warnsAbove?: number };
}) {
	const fill =
		meter &&
		meter.warnsAbove !== undefined &&
		meter.fraction !== undefined &&
		meter.fraction >= meter.warnsAbove
			? systemColors.orange
			: meter?.tint;
	return (
		<View style={{ flex: 1, gap: 4 }}>
			<Text numberOfLines={1} style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
				{title}
			</Text>
			<Text
				numberOfLines={1}
				style={[m3Type.titleSmall, { color: colors.label, fontVariant: ['tabular-nums'] }]}
			>
				{value ?? '—'}
			</Text>
			<View style={{ opacity: meter ? 1 : 0 }}>
				<Meter fraction={meter?.fraction ?? 0} tint={fill ?? systemColors.gray} />
			</View>
		</View>
	);
}

function BusiestRow({
	entry,
	environmentName
}: {
	entry: BusiestEntry;
	environmentName: string | undefined;
}) {
	const isDark = useIsDark();
	const { container, sample } = entry;
	const running = containerIsRunning(container);
	const metric = (progress: number, tint: string, value: string) => (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
			<Text style={[m3Type.labelMedium, { color: colors.label, fontVariant: ['tabular-nums'] }]}>
				{value}
			</Text>
			<MetricRing progress={progress} tint={tint} size={14} lineWidth={2.5} />
		</View>
	);
	return (
		<View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
			<View>
				<CachedAsyncImage
					url={containerIconURL(container, isDark)}
					size={36}
					tiled
					fallback={<RowIcon systemImage="cube.box.fill" tint={systemColors.orange} />}
				/>
				<View
					style={{
						position: 'absolute',
						right: -2,
						bottom: -2,
						width: 10,
						height: 10,
						borderRadius: 5,
						backgroundColor: running ? systemColors.green : withOpacity('#8E8E93', 0.5)
					}}
				/>
			</View>
			<View style={{ flex: 1, gap: 6 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]}>
					{containerDisplayName(container)}
				</Text>
				<EnvironmentLabel name={environmentName} />
			</View>
			<View style={{ alignItems: 'flex-end', gap: 6, minWidth: 76 }}>
				{metric((sample.cpuPercent ?? 0) / 100, systemColors.blue, ResourceMetricsText.cpu(sample))}
				{metric(
					ResourceMetricsText.memoryPercent(sample) / 100,
					systemColors.purple,
					ResourceMetricsText.memoryUsed(sample)
				)}
			</View>
		</View>
	);
}

function HostRow({
	model,
	environment,
	index,
	info,
	volumes,
	isVisible,
	onOpenEnvironment
}: {
	model: AllEnvironmentsDashboardModel;
	environment: Environment;
	index: number;
	info: DockerInfo | undefined;
	volumes: number | undefined;
	isVisible: (id: AgentCardFieldID) => boolean;
	onOpenEnvironment: (environment: Environment) => void;
}) {
	const isOnline = environmentIsOnline(environment);
	const disk = useHostDiskPercent(environment.id);
	const counts = useEnvironmentCounts(environment.id, info);
	const running = counts?.running;
	const total = counts?.total;
	const images = counts?.images;
	return (
		<View>
			{index > 0 ? (
				<View style={{ height: 1, marginHorizontal: 20, backgroundColor: colors.separator }} />
			) : null}
			<Pressable
				onPress={() => onOpenEnvironment(environment)}
				android_ripple={{ color: colors.separator as string }}
				accessibilityRole="button"
				accessibilityLabel={[
					displayName(environment),
					isOnline ? 'online' : 'offline',
					counts && isVisible('containers')
						? `${running} of ${total} containers running`
						: undefined,
					images !== undefined && isVisible('images') ? pluralCount(images, 'image') : undefined,
					volumes !== undefined && isVisible('volumes')
						? pluralCount(volumes, 'volume')
						: undefined,
					disk !== undefined && isVisible('disk')
						? `disk ${disk.toFixed(0)} percent full`
						: undefined
				]
					.filter(Boolean)
					.join(', ')}
				style={{ paddingHorizontal: 20, paddingVertical: 12, gap: 10 }}
			>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
					<View
						style={{
							width: 8,
							height: 8,
							borderRadius: 4,
							backgroundColor: model.colorFor(environment, index)
						}}
					/>
					<Text numberOfLines={1} style={[m3Type.titleSmall, { flex: 1, color: colors.label }]}>
						{displayName(environment)}
					</Text>
					{!isOnline ? (
						<Text style={[m3Type.bodySmall, { color: systemColors.orange }]}>Offline</Text>
					) : null}
					<DashboardRowChevron />
				</View>
				{hostRowFields.some((field) => isVisible(field.id)) ? (
					<View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
						{isVisible('containers') ? (
							<HostStat
								title="Running"
								value={counts ? `${running}/${total}` : undefined}
								meter={{
									fraction: total !== undefined && total > 0 ? (running ?? 0) / total : undefined,
									tint: systemColors.green
								}}
							/>
						) : null}
						{isVisible('images') ? (
							<HostStat title="Images" value={images !== undefined ? String(images) : undefined} />
						) : null}
						{isVisible('volumes') ? (
							<HostStat
								title="Volumes"
								value={volumes !== undefined ? String(volumes) : undefined}
							/>
						) : null}
						{isVisible('disk') ? (
							<HostStat
								title="Disk"
								value={disk !== undefined ? percent0(disk) : undefined}
								meter={{
									fraction: disk !== undefined ? disk / 100 : undefined,
									tint: systemColors.teal,
									warnsAbove: 0.9
								}}
							/>
						) : null}
					</View>
				) : null}
			</Pressable>
		</View>
	);
}

function PruneButton({ onPress }: { onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 6,
				height: 36,
				paddingHorizontal: 14,
				borderRadius: 18,
				borderWidth: 1,
				borderColor: m3.outline,
				overflow: 'hidden'
			}}
		>
			<Icon name="trash" size={16} color={m3.primary} />
			<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Prune</Text>
		</Pressable>
	);
}

function UsageWidget({ model }: WidgetProps) {
	const usage = useUsageCard(model);
	return (
		<WidgetCard
			appearance={info.usage}
			accessory={
				<Segmented<UsageMetric>
					options={[
						{ label: 'CPU', value: 'CPU' },
						{ label: 'Memory', value: 'Memory' }
					]}
					selection={model.usageMetric}
					onChange={model.setUsageMetric}
				/>
			}
		>
			{usage.statsError ? (
				<WidgetMessage text={usage.statsError} />
			) : usage.waitingForStats ? (
				<WidgetLoading label="Waiting for live stats…" />
			) : (
				<>
					<View style={{ gap: 2 }}>
						<BigValue value={{ amount: usage.headline?.value ?? '—' }} />
						{usage.headline ? (
							<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
								{usage.headline.detail}
							</Text>
						) : null}
					</View>
					<LineChart
						lines={usage.usageLines}
						height={150}
						domain={usageDomain}
						formatTick={(value) => `${value}%`}
						liveWindowMs={usageWindowSeconds * 1000}
						showsTime
						label={`${model.usageMetric} usage over time for each agent`}
					/>
					<View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 }}>
						{usage.usageLines.map((line) => (
							<View key={line.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
								<Dot color={line.tint} />
								<Text
									numberOfLines={1}
									style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}
								>
									{line.name}
								</Text>
								<Text
									style={[
										m3Type.labelMedium,
										{ color: colors.label, fontVariant: ['tabular-nums'] }
									]}
								>
									{line.current === undefined ? '—' : percent0(line.current)}
								</Text>
							</View>
						))}
					</View>
				</>
			)}
			{model.showsStreamCapNote ? (
				<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
					{`Live usage covers the first ${model.maxStreams} agents. Change this in App Settings.`}
				</Text>
			) : null}
		</WidgetCard>
	);
}

function BusiestWidget({ model, props }: WidgetProps) {
	const busiest = useBusiestCard(model);
	return (
		<WidgetCard
			appearance={info.busiest}
			accessory={
				<Segmented
					options={[
						{ label: 'CPU', value: 'cpuUsage' },
						{ label: 'Memory', value: 'memoryUsage' }
					]}
					selection={model.busiestSort}
					onChange={model.setBusiestSort}
				/>
			}
		>
			{!busiest.isLive && busiest.updatedAt !== undefined && busiest.entries.length > 0 ? (
				<Text
					style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}
				>{`Updated ${relativeNamed(busiest.updatedAt)}`}</Text>
			) : null}
			{busiest.entries.length > 0 ? (
				<WidgetRows
					items={busiest.entries}
					keyFor={(entry) => entry.id}
					labelFor={(entry) =>
						`${containerDisplayName(entry.container)}, ${ResourceMetricsText.accessibility(entry.sample)}`
					}
					onPress={(entry) => props.onOpenContainer(entry.container, entry.environmentID)}
				>
					{(entry) => (
						<BusiestRow
							entry={entry}
							environmentName={model.environmentName(entry.environmentID)}
						/>
					)}
				</WidgetRows>
			) : busiest.isLive ? (
				<WidgetMessage text="No running containers" />
			) : (
				<WidgetLoading label="Sampling containers…" />
			)}
		</WidgetCard>
	);
}

function HealthyStat({ model }: WidgetProps) {
	const stat = useHealthyStat(model);
	return <StatTile appearance={info.healthy} value={stat.value} detail={stat.detail} />;
}

function AttentionCountStat({ model, props }: WidgetProps) {
	const attention = useOverviewAttention(model);
	return (
		<StatTile
			appearance={info.attentionCount}
			value={String(attention.items.length)}
			detail={`${attention.critical} critical`}
			loading={attention.loading}
			onPress={props.onOpenAttention}
		/>
	);
}

function UpdatesStat({ model, props }: WidgetProps) {
	const pending = model.counts.updates;
	return (
		<StatTile
			appearance={info.updates}
			value={pending === undefined ? undefined : formatCount(pending)}
			detail={
				pending === undefined ? 'Checking…' : pending === 0 ? 'Up to date' : 'Updates available'
			}
			onPress={props.onOpenUpdates}
		/>
	);
}

function RiskStat({ props }: WidgetProps) {
	const risk = useRiskStat();
	const delta =
		risk.delta !== undefined && risk.delta !== 0
			? `${risk.delta > 0 ? '↑' : '↓'}${Math.abs(risk.delta)} · `
			: '';
	return (
		<StatTile
			appearance={info.risk}
			value={risk.score === undefined ? undefined : String(risk.score)}
			detail={
				risk.failed
					? 'Unavailable'
					: risk.score === undefined
						? 'No scan'
						: `${delta}${risk.knownExploited} known exploited`
			}
			loading={risk.loading}
			onPress={props.onOpenSecurity}
		/>
	);
}

function ReclaimableStat() {
	const reclaimable = useReclaimable();
	return (
		<StatTile
			appearance={info.reclaimableTotal}
			value={reclaimable.failed ? undefined : byteString(reclaimable.total)}
			detail={
				reclaimable.environmentCount > 1
					? `Across ${reclaimable.environmentCount} agents`
					: 'Unused data'
			}
			loading={reclaimable.loading}
		/>
	);
}

function ContainerStateStat({ id, model, props }: WidgetProps & { id: 'unhealthy' | 'stopped' }) {
	const totals = useContainerTotals(model);
	const count = id === 'unhealthy' ? totals.unhealthyContainers : totals.stoppedContainers;
	return (
		<StatTile
			appearance={info[id]}
			value={count === undefined ? undefined : formatCount(count)}
			detail={
				totals.totalContainers === undefined
					? 'Unavailable'
					: `of ${pluralCount(totals.totalContainers, 'container')}`
			}
			onPress={() => props.onOpenTab('containers', id === 'unhealthy' ? 'Unhealthy' : 'Stopped')}
		/>
	);
}

function VolumesStat({ model, props }: WidgetProps) {
	const { volumes } = model.counts;
	return (
		<StatTile
			appearance={info.volumes}
			value={volumes === undefined ? undefined : formatCount(volumes)}
			detail={`Across ${pluralCount(model.environments.length, 'agent')}`}
			onPress={() => props.onOpenTab('volumes')}
		/>
	);
}

function BuiltInStat({ id, ...widget }: WidgetProps & { id: DashboardWidgetID }) {
	switch (id) {
		case 'healthy':
			return <HealthyStat {...widget} />;
		case 'attentionCount':
			return <AttentionCountStat {...widget} />;
		case 'updates':
			return <UpdatesStat {...widget} />;
		case 'risk':
			return <RiskStat {...widget} />;
		case 'unhealthy':
		case 'stopped':
			return <ContainerStateStat id={id} {...widget} />;
		case 'volumes':
			return <VolumesStat {...widget} />;
		case 'reclaimableTotal':
			return <ReclaimableStat />;
		default:
			return null;
	}
}

const severityColor = (severity: OverviewAttentionSeverity) =>
	severity === 'critical'
		? systemColors.red
		: severity === 'warning'
			? systemColors.orange
			: systemColors.blue;

function AttentionWidget({ model, props }: WidgetProps) {
	const attention = useOverviewAttention(model);
	const [sort, setSort] = useState<OverviewAttentionSort>('impact');
	const items = sortOverviewAttention(attention.items, sort).slice(0, overviewListLimit);
	return (
		<WidgetCard
			appearance={info.attention}
			accessory={
				<Segmented<OverviewAttentionSort>
					options={[
						{ label: 'Impact', value: 'impact' },
						{ label: 'Newest', value: 'newest' }
					]}
					selection={sort}
					onChange={setSort}
				/>
			}
		>
			{attention.loading ? (
				<WidgetLoading />
			) : items.length === 0 ? (
				<WidgetMessage text={attention.failed ? 'Unavailable' : 'No issues'} />
			) : (
				<WidgetRows
					items={items}
					keyFor={(item) => item.key}
					onPress={(item) => props.onAttention(item.action)}
				>
					{(item) => (
						<>
							<Dot color={severityColor(item.severity)} />
							<RowText
								title={item.title}
								detail={item.detail}
								badge={item.count}
								agent={item.environmentID ? agentLabel(model, item.environmentID) : undefined}
							/>
							<Text style={[m3Type.labelLarge, { color: m3.primary }]}>{item.actionLabel}</Text>
						</>
					)}
				</WidgetRows>
			)}
		</WidgetCard>
	);
}

function ActivityWidget({ model, props }: WidgetProps) {
	const recent = useRecentActivity();
	const [filter, setFilter] = useState<ActivityFilter>('all');
	const groups = filterActivityGroups(recent.groups, filter);
	return (
		<WidgetCard appearance={info.activity} onOpen={() => props.onOpenActivity()}>
			<View style={{ flexDirection: 'row' }}>
				<Segmented<ActivityFilter>
					options={[
						{ label: 'All', value: 'all' },
						{ label: 'Deploys', value: 'deploys' },
						{ label: 'Failures', value: 'failures' }
					]}
					selection={filter}
					onChange={setFilter}
				/>
			</View>
			{recent.loading ? (
				<WidgetLoading />
			) : groups.length === 0 ? (
				<WidgetMessage text={recent.failed ? 'Unavailable' : 'No recent activity'} />
			) : (
				<WidgetRows
					items={groups}
					keyFor={(group) => group.key}
					onPress={(group) =>
						props.onOpenActivity(group.activity.status === 'failed' ? 'failed' : undefined)
					}
				>
					{({ activity, ids }) => {
						const title = activityTitle(activity);
						const at = activityTime(activity);
						return (
							<>
								<Dot color={materialTint(activityStatusTint(activity.status))} />
								<RowText
									title={[
										activity.status === 'failed' ? `${title} failed` : title,
										activity.resourceName
									]
										.filter(Boolean)
										.join(' · ')}
									badge={ids.length}
									agent={agentLabel(model, activityEnvironmentID(activity))}
								/>
								{at !== undefined ? <TrailingCaption text={relativeNamed(at)} /> : null}
							</>
						);
					}}
				</WidgetRows>
			)}
		</WidgetCard>
	);
}

function JobsWidget({ model, props }: WidgetProps) {
	const upcoming = useUpcomingJobs();
	return (
		<WidgetCard appearance={info.jobs}>
			{upcoming.loading ? (
				<WidgetLoading />
			) : upcoming.jobs.length === 0 ? (
				<WidgetMessage text={upcoming.failed ? 'Unavailable' : 'No upcoming jobs'} />
			) : (
				<WidgetRows
					items={upcoming.jobs}
					keyFor={(entry) => `${entry.environmentID}:${entry.job.id}`}
					onPress={(entry) => props.onOpenJobs(entry.environmentID)}
				>
					{(entry) => (
						<>
							<RowText title={jobLabel(entry.job)} agent={agentLabel(model, entry.environmentID)} />
							<TrailingCaption text={relativeNamed(entry.nextRun)} />
						</>
					)}
				</WidgetRows>
			)}
		</WidgetCard>
	);
}

function ReclaimableWidget({ model, props }: WidgetProps) {
	const widget = useReclaimableGlance(model);
	return (
		<GlancePanel
			appearance={info.reclaimable}
			widget={widget}
			accessory={
				props.canPrune && widget.value ? <PruneButton onPress={props.onPrune} /> : undefined
			}
		/>
	);
}

function TopContainers({
	id,
	entries,
	loading,
	emptyText,
	valueFor,
	model,
	props
}: WidgetProps & {
	id: 'memory' | 'network';
	entries: readonly BusiestEntry[];
	loading: boolean;
	emptyText: string;
	valueFor: (entry: BusiestEntry) => string;
}) {
	return (
		<WidgetCard appearance={info[id]}>
			{entries.length > 0 ? (
				<WidgetRows
					items={entries}
					keyFor={(entry) => entry.id}
					onPress={(entry) => props.onOpenContainer(entry.container, entry.environmentID)}
				>
					{(entry) => (
						<>
							<RowText
								title={containerDisplayName(entry.container)}
								agent={agentLabel(model, entry.environmentID)}
							/>
							<TrailingCaption text={valueFor(entry)} />
						</>
					)}
				</WidgetRows>
			) : loading ? (
				<WidgetLoading />
			) : (
				<WidgetMessage text={emptyText} />
			)}
		</WidgetCard>
	);
}

function TopMemoryWidget(widget: WidgetProps) {
	return (
		<TopContainers
			id="memory"
			{...useTopMemory(widget.model)}
			emptyText="No running containers"
			valueFor={(entry) => ResourceMetricsText.memoryUsed(entry.sample)}
			{...widget}
		/>
	);
}

function TopNetworkWidget(widget: WidgetProps) {
	return (
		<TopContainers
			id="network"
			{...useTopNetwork(widget.model)}
			emptyText="No network traffic"
			valueFor={({ sample }) =>
				`↓ ${StatsText.rate(sample.networkRxBytesPerSecond ?? 0)}  ↑ ${StatsText.rate(sample.networkTxBytesPerSecond ?? 0)}`
			}
			{...widget}
		/>
	);
}

function EnvironmentsWidget({ model, props }: WidgetProps) {
	const fields = useAgentCardFields(hostRowFields);
	return (
		<WidgetCard appearance={info.environments} accessory={<AgentFieldsMenu model={fields} />}>
			<BigValue
				value={{ amount: String(model.onlineCount) }}
				caption={`of ${model.environments.length} online`}
			/>
			<View style={{ marginHorizontal: -20, marginVertical: -6 }}>
				{model.environments.map((environment, index) => (
					<HostRow
						key={environment.id}
						model={model}
						environment={environment}
						index={index}
						info={props.dockerInfo[environment.id]}
						volumes={props.volumeCounts[environment.id]}
						isVisible={fields.isVisible}
						onOpenEnvironment={props.onOpenEnvironment}
					/>
				))}
			</View>
		</WidgetCard>
	);
}

function ContainersWidget({ model, props }: WidgetProps) {
	return (
		<GlancePanel
			appearance={info.containers}
			widget={useContainersGlance(model)}
			onPress={() => props.onOpenTab('containers')}
		/>
	);
}

function ProjectsWidget({ model, props }: WidgetProps) {
	return (
		<GlancePanel
			appearance={info.projects}
			widget={useProjectsGlance(model)}
			onPress={() => props.onOpenTab('projects')}
		/>
	);
}

function ImagesWidget({ model, props }: WidgetProps) {
	return (
		<GlancePanel
			appearance={info.images}
			widget={useImagesGlance(model)}
			onPress={() => props.onOpenTab('images')}
		/>
	);
}

function CPUWidget({ model }: WidgetProps) {
	return <GlancePanel appearance={info.cpu} widget={useCPUGlance(model)} />;
}

function MemoryWidget({ model }: WidgetProps) {
	return <GlancePanel appearance={info.hostMemory} widget={useMemoryGlance(model)} />;
}

function DiskWidget({ model }: WidgetProps) {
	return <GlancePanel appearance={info.disk} widget={useDiskGlance(model)} />;
}

function NetworkWidget({ model }: WidgetProps) {
	return <GlancePanel appearance={info.throughput} widget={useNetworkGlance(model)} />;
}

function TemperatureWidget({ model }: WidgetProps) {
	return <GlancePanel appearance={info.temperature} widget={useTemperatureGlance(model)} />;
}

function VulnerabilitiesWidget({ props }: WidgetProps) {
	return (
		<GlancePanel
			appearance={info.vulnerabilities}
			widget={useVulnerabilitiesGlance()}
			onPress={props.onOpenSecurity}
		/>
	);
}

function RiskTrendWidget({ props }: WidgetProps) {
	return (
		<GlancePanel
			appearance={info.riskTrend}
			widget={useRiskTrendGlance()}
			onPress={props.onOpenSecurity}
		/>
	);
}

function BuiltInPanel({ id, ...widget }: WidgetProps & { id: DashboardWidgetID }) {
	switch (id) {
		case 'environments':
			return <EnvironmentsWidget {...widget} />;
		case 'containers':
			return <ContainersWidget {...widget} />;
		case 'projects':
			return <ProjectsWidget {...widget} />;
		case 'images':
			return <ImagesWidget {...widget} />;
		case 'usage':
			return <UsageWidget {...widget} />;
		case 'cpu':
			return <CPUWidget {...widget} />;
		case 'hostMemory':
			return <MemoryWidget {...widget} />;
		case 'disk':
			return <DiskWidget {...widget} />;
		case 'throughput':
			return <NetworkWidget {...widget} />;
		case 'temperature':
			return <TemperatureWidget {...widget} />;
		case 'busiest':
			return <BusiestWidget {...widget} />;
		case 'memory':
			return <TopMemoryWidget {...widget} />;
		case 'network':
			return <TopNetworkWidget {...widget} />;
		case 'attention':
			return <AttentionWidget {...widget} />;
		case 'activity':
			return <ActivityWidget {...widget} />;
		case 'jobs':
			return <JobsWidget {...widget} />;
		case 'vulnerabilities':
			return <VulnerabilitiesWidget {...widget} />;
		case 'riskTrend':
			return <RiskTrendWidget {...widget} />;
		case 'reclaimable':
			return <ReclaimableWidget {...widget} />;
		case 'pinned':
			return widget.props.pinned;
		default:
			return null;
	}
}

function StatWidget({ entry, ...widget }: WidgetProps & { entry: DashboardWidgetEntry }) {
	return entry.custom ? (
		<CustomStatTile widget={entry.custom} model={widget.model} {...widget.props} />
	) : (
		<BuiltInStat id={entry.id} {...widget} />
	);
}

function PanelWidget({ entry, ...widget }: WidgetProps & { entry: DashboardWidgetEntry }) {
	return entry.custom ? (
		<CustomPanel widget={entry.custom} model={widget.model} {...widget.props} />
	) : (
		<BuiltInPanel id={entry.id} {...widget} />
	);
}

export function AllEnvironmentsDashboard(props: AllEnvironmentsDashboardProps) {
	const model = useAllEnvironmentsDashboard({
		environments: props.environments,
		counts: props.counts,
		isAdmin: props.isAdmin,
		hasPinned: props.pinned !== null
	});
	const firstStats = model.groups.findIndex((group) => group.kind === 'stats');
	return (
		<View style={{ gap: 12 }}>
			{model.groups.map((group, index) => (
				<CardEntranceView
					key={group.key}
					id={`dashboard.widget.${group.key}`}
					index={Math.min(index, 5)}
					style={{ gap: 12 }}
				>
					{group.kind === 'stats' ? (
						<>
							{chunk(group.entries, 2).map((pair) => (
								<View
									key={pair.map((entry) => entry.id).join('|')}
									style={{ flexDirection: 'row', gap: 12 }}
								>
									{pair.map((entry) => (
										<StatWidget key={entry.id} entry={entry} model={model} props={props} />
									))}
									{pair.length === 1 ? <View style={{ flex: 1 }} /> : null}
								</View>
							))}
							{index === firstStats ? props.totalsFootnote : null}
						</>
					) : (
						<View>
							<PanelWidget entry={group.entry} model={model} props={props} />
						</View>
					)}
				</CardEntranceView>
			))}
			<Pressable
				onPress={props.onEditLayout}
				accessibilityRole="button"
				android_ripple={{ color: colors.separator as string }}
				style={{
					marginTop: 8,
					flexDirection: 'row',
					alignItems: 'center',
					justifyContent: 'center',
					gap: 8,
					height: 40,
					borderRadius: 20,
					borderWidth: 1,
					borderColor: m3.outline
				}}
			>
				<Icon name="square.grid.2x2" size={18} color={m3.primary} />
				<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Edit Dashboard</Text>
			</Pressable>
		</View>
	);
}

function chunk<T>(items: readonly T[], size: number): T[][] {
	const rows: T[][] = [];
	for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
	return rows;
}
