import {
	Button,
	Circle,
	Divider,
	Grid,
	HStack,
	Picker,
	RNHostView,
	Spacer,
	Text,
	VStack,
	ZStack
} from '@expo/ui/swift-ui';
import {
	accessibilityAddTraits,
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	contentTransition,
	controlSize,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	monospacedDigit,
	opacity,
	padding,
	pickerStyle,
	shapes,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { View } from 'react-native';

import { formatCount } from '@/core/number-formatting';
import { pluralCount } from '@/core/plural';
import { activityStatusTint } from '@/features/activities/activity-display';
import { swiftTint } from '@/features/activities/activity-swiftui';
import { StatsText } from '@/features/containers/container-stats-frame';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { DockerInfo } from '@/sdk/models/system/DockerInfo';
import type { BusiestEntry } from '@/stores/busiest-containers-logic';
import { environmentIsOnline } from '@/stores/dashboard-stream-logic';
import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { MeterSwiftUI } from '@/ui/charts/meter-swiftui';
import { MetricRing } from '@/ui/charts/metric-ring';
import { useIsDark, useReduceMotion } from '@/ui/components/accessibility';
import { CachedAsyncImageSwiftUI } from '@/ui/components/cached-async-image-swiftui';
import { EnvironmentLabel } from '@/ui/components/environment-label';
import { BigValue } from '@/ui/components/glance-card';
import { RowIcon } from '@/ui/components/row-icon';
import {
	CardEntrance,
	cardRowLinkStyle,
	hashKey,
	motionAwareAnimation
} from '@/ui/components/swiftui-motion';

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
	secondaryStyle,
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

function HostStatColumn({
	title,
	value,
	meter
}: {
	title: string;
	value: string | undefined;
	meter?: { fraction: number | undefined; tint: string; warnsAbove?: number };
}) {
	const reduceMotion = useReduceMotion();
	const fraction = Math.min(Math.max(meter?.fraction ?? 0, 0), 1);
	const fill =
		meter &&
		meter.warnsAbove !== undefined &&
		meter.fraction !== undefined &&
		meter.fraction >= meter.warnsAbove
			? systemColors.orange
			: meter?.tint;
	return (
		<VStack
			alignment="leading"
			spacing={4}
			modifiers={[lineLimit(1), frame({ maxWidth: Infinity, alignment: 'leading' })]}
		>
			<Text
				modifiers={[
					font({ textStyle: 'caption2' }),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' })
				]}
			>
				{title}
			</Text>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					monospacedDigit(),
					contentTransition('numericText'),
					...motionAwareAnimation(Motion.state, hashKey(value ?? ''), reduceMotion)
				]}
			>
				{value ?? '—'}
			</Text>
			<VStack modifiers={[opacity(meter ? 1 : 0)]}>
				<MeterSwiftUI fraction={fraction} tint={fill ?? systemColors.gray} />
			</VStack>
		</VStack>
	);
}

function BusiestContainerRow({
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
		<HStack spacing={6} modifiers={[lineLimit(1), fixedSize()]}>
			<Text
				modifiers={[
					font({ textStyle: 'caption', weight: 'semibold' }),
					monospacedDigit(),
					contentTransition('numericText')
				]}
			>
				{value}
			</Text>
			<HStack modifiers={[frame({ width: 14, height: 14 })]}>
				<RNHostView matchContents>
					<View>
						<MetricRing progress={progress} tint={tint} size={14} lineWidth={2.5} />
					</View>
				</RNHostView>
			</HStack>
		</HStack>
	);
	return (
		<HStack
			spacing={12}
			modifiers={[
				accessibilityElement('combine'),
				accessibilityLabel(
					[
						containerDisplayName(container),
						running ? 'running' : 'stopped',
						container.image,
						container.status,
						ResourceMetricsText.accessibility(sample),
						environmentName
					]
						.filter(Boolean)
						.join(', ')
				)
			]}
		>
			<ZStack alignment="bottomTrailing" modifiers={[accessibilityHidden(true)]}>
				<CachedAsyncImageSwiftUI
					url={containerIconURL(container, isDark)}
					size={36}
					tiled
					fallback={<RowIcon systemImage="cube.box.fill" tint={systemColors.orange} />}
				/>
				<Circle
					modifiers={[
						foregroundStyle(running ? systemColors.green : withOpacity('#8E8E93', 0.5)),
						frame({ width: 10, height: 10 }),
						padding({ trailing: -2, bottom: -2 })
					]}
				/>
			</ZStack>
			<VStack alignment="leading" spacing={6}>
				<VStack alignment="leading" spacing={2}>
					<Text modifiers={[font({ textStyle: 'body' })]}>{containerDisplayName(container)}</Text>
				</VStack>
				<EnvironmentLabel name={environmentName} />
			</VStack>
			<Spacer minLength={8} />
			<VStack
				alignment="trailing"
				spacing={6}
				modifiers={[frame({ minWidth: 76, alignment: 'trailing' })]}
			>
				{metric((sample.cpuPercent ?? 0) / 100, systemColors.blue, ResourceMetricsText.cpu(sample))}
				{metric(
					ResourceMetricsText.memoryPercent(sample) / 100,
					systemColors.purple,
					ResourceMetricsText.memoryUsed(sample)
				)}
			</VStack>
		</HStack>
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
	const label = [
		displayName(environment),
		isOnline ? 'online' : 'offline',
		counts && isVisible('containers') ? `${running} of ${total} containers running` : undefined,
		images !== undefined && isVisible('images') ? pluralCount(images, 'image') : undefined,
		volumes !== undefined && isVisible('volumes') ? pluralCount(volumes, 'volume') : undefined,
		disk !== undefined && isVisible('disk') ? `disk ${disk.toFixed(0)} percent full` : undefined
	]
		.filter(Boolean)
		.join(', ');
	return (
		<VStack spacing={0}>
			{index > 0 ? <Divider /> : null}
			<Button onPress={() => onOpenEnvironment(environment)} modifiers={[cardRowLinkStyle()]}>
				<VStack
					alignment="leading"
					spacing={10}
					modifiers={[
						padding({ vertical: 12 }),
						contentShape(shapes.rectangle()),
						accessibilityElement('ignore'),
						accessibilityLabel(label),
						accessibilityAddTraits(['isButton'])
					]}
				>
					<HStack spacing={8}>
						<Circle
							modifiers={[
								foregroundStyle(model.colorFor(environment, index)),
								frame({ width: 8, height: 8 })
							]}
						/>
						<Text
							modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), lineLimit(1)]}
						>
							{displayName(environment)}
						</Text>
						<Spacer minLength={8} />
						{!isOnline ? (
							<Text
								modifiers={[font({ textStyle: 'caption' }), foregroundStyle(systemColors.orange)]}
							>
								Offline
							</Text>
						) : null}
						<DashboardRowChevron />
					</HStack>
					{hostRowFields.some((field) => isVisible(field.id)) ? (
						<HStack alignment="top" spacing={14}>
							{isVisible('containers') ? (
								<HostStatColumn
									title="Running"
									value={counts ? `${running}/${total}` : undefined}
									meter={{
										fraction: total !== undefined && total > 0 ? (running ?? 0) / total : undefined,
										tint: systemColors.green
									}}
								/>
							) : null}
							{isVisible('images') ? (
								<HostStatColumn
									title="Images"
									value={images !== undefined ? String(images) : undefined}
								/>
							) : null}
							{isVisible('volumes') ? (
								<HostStatColumn
									title="Volumes"
									value={volumes !== undefined ? String(volumes) : undefined}
								/>
							) : null}
							{isVisible('disk') ? (
								<HostStatColumn
									title="Disk"
									value={disk !== undefined ? percent0(disk) : undefined}
									meter={{
										fraction: disk !== undefined ? disk / 100 : undefined,
										tint: systemColors.teal,
										warnsAbove: 0.9
									}}
								/>
							) : null}
						</HStack>
					) : null}
				</VStack>
			</Button>
		</VStack>
	);
}

function SegmentedPicker<T extends string>({
	label,
	options,
	selection,
	onChange,
	fillsWidth = false
}: {
	label: string;
	options: readonly { label: string; value: T }[];
	selection: T;
	onChange: (value: T) => void;
	fillsWidth?: boolean;
}) {
	return (
		<Picker<T>
			label={label}
			selection={selection}
			onSelectionChange={onChange}
			modifiers={[pickerStyle('segmented'), ...(fillsWidth ? [] : [fixedSize()])]}
		>
			{options.map((option) => (
				<Text key={option.value} modifiers={[tag(option.value)]}>
					{option.label}
				</Text>
			))}
		</Picker>
	);
}

function UsageWidget({ model }: WidgetProps) {
	const usage = useUsageCard(model);
	return (
		<WidgetCard
			appearance={info.usage}
			accessory={
				<SegmentedPicker<UsageMetric>
					label="Metric"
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
					<VStack alignment="leading" spacing={2}>
						<BigValue value={{ amount: usage.headline?.value ?? '—' }} />
						{usage.headline ? (
							<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondaryStyle)]}>
								{usage.headline.detail}
							</Text>
						) : null}
					</VStack>
					<LineChartSwiftUI
						lines={usage.usageLines}
						height={150}
						domain={usageDomain}
						formatTick={(value) => `${value}%`}
						liveWindowMs={usageWindowSeconds * 1000}
						showsTime
						label={`${model.usageMetric} usage over time for each agent`}
					/>
					<VStack alignment="leading" spacing={8}>
						{chunk(usage.usageLines, 2).map((pair) => (
							<HStack key={pair.map((line) => line.id).join('|')} spacing={16}>
								{pair.map((line) => (
									<HStack
										key={line.id}
										spacing={6}
										modifiers={[
											font({ textStyle: 'footnote' }),
											lineLimit(1),
											frame({ maxWidth: Infinity })
										]}
									>
										<Dot color={line.tint} />
										<Text modifiers={[foregroundStyle(secondaryStyle)]}>{line.name}</Text>
										<Spacer minLength={4} />
										<Text
											modifiers={[
												font({ textStyle: 'footnote', weight: 'semibold' }),
												monospacedDigit(),
												contentTransition('numericText')
											]}
										>
											{line.current === undefined ? '—' : percent0(line.current)}
										</Text>
									</HStack>
								))}
								{pair.length === 1 ? <Spacer modifiers={[frame({ maxWidth: Infinity })]} /> : null}
							</HStack>
						))}
					</VStack>
				</>
			)}
			{model.showsStreamCapNote ? (
				<Text modifiers={[font({ textStyle: 'caption2' }), foregroundStyle(secondaryStyle)]}>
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
				<SegmentedPicker
					label="Sort"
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
					modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondaryStyle)]}
				>{`Updated ${relativeNamed(busiest.updatedAt)}`}</Text>
			) : null}
			{busiest.entries.length > 0 ? (
				<WidgetRows
					items={busiest.entries}
					keyFor={(entry) => entry.id}
					onPress={(entry) => props.onOpenContainer(entry.container, entry.environmentID)}
				>
					{(entry) => (
						<BusiestContainerRow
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
	const accent = useAccentColor();
	const attention = useOverviewAttention(model);
	const [sort, setSort] = useState<OverviewAttentionSort>('impact');
	const items = sortOverviewAttention(attention.items, sort).slice(0, overviewListLimit);
	return (
		<WidgetCard
			appearance={info.attention}
			accessory={
				<SegmentedPicker<OverviewAttentionSort>
					label="Sort"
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
							<Spacer minLength={8} />
							<Text
								modifiers={[
									font({ textStyle: 'subheadline', weight: 'medium' }),
									foregroundStyle(accent),
									fixedSize()
								]}
							>
								{item.actionLabel}
							</Text>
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
			<SegmentedPicker<ActivityFilter>
				label="Filter"
				options={[
					{ label: 'All', value: 'all' },
					{ label: 'Deploys', value: 'deploys' },
					{ label: 'Failures', value: 'failures' }
				]}
				selection={filter}
				onChange={setFilter}
				fillsWidth
			/>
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
								<Dot color={swiftTint(activityStatusTint(activity.status))} />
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
								<Spacer minLength={8} />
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
							<Spacer minLength={8} />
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
				props.canPrune && widget.value ? (
					<Button
						label="Prune"
						systemImage="trash"
						onPress={props.onPrune}
						modifiers={[buttonStyle('bordered'), controlSize('small')]}
					/>
				) : undefined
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
							<Spacer minLength={8} />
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
			<VStack spacing={0} modifiers={[padding({ vertical: -6 })]}>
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
			</VStack>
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
		<VStack alignment="leading" spacing={16}>
			{model.groups.map((group, index) => (
				<CardEntrance
					key={group.key}
					id={`dashboard.widget.${group.key}`}
					index={Math.min(index, 5)}
				>
					{group.kind === 'stats' ? (
						<VStack alignment="leading" spacing={10}>
							<Grid horizontalSpacing={16} verticalSpacing={16} alignment="topLeading">
								{chunk(group.entries, 2).map((pair) => (
									<Grid.Row key={pair.map((entry) => entry.id).join('|')}>
										{pair.map((entry) => (
											<StatWidget key={entry.id} entry={entry} model={model} props={props} />
										))}
										{pair.length === 1 ? (
											<Spacer modifiers={[frame({ maxWidth: Infinity })]} />
										) : null}
									</Grid.Row>
								))}
							</Grid>
							{index === firstStats ? props.totalsFootnote : null}
						</VStack>
					) : (
						<PanelWidget entry={group.entry} model={model} props={props} />
					)}
				</CardEntrance>
			))}
			<Button
				label="Edit Dashboard"
				systemImage="square.grid.2x2"
				onPress={props.onEditLayout}
				modifiers={[buttonStyle('bordered'), frame({ maxWidth: Infinity }), padding({ top: 8 })]}
			/>
		</VStack>
	);
}

function chunk<T>(items: readonly T[], size: number): T[][] {
	const rows: T[][] = [];
	for (let i = 0; i < items.length; i += size) rows.push(items.slice(i, i + size));
	return rows;
}
