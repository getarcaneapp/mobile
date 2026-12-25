import { Host } from '@/ui/host';
import {
	Circle,
	HStack,
	Picker,
	RNHostView,
	ScrollView,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityHidden,
	background,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	monospacedDigit,
	padding,
	pickerStyle,
	refreshable,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import type { MetricsRange } from '@/sdk/models/metrics/Metrics';
import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { ErrorBanner } from '@/ui/components/error-banner';
import { DashboardCardBackground } from '@/ui/components/swiftui-surfaces';
import { UnavailableView } from '@/ui/components/unavailable-view';

import { StatsLineChart } from '@/features/containers/stats-chart';

import { metricsRangeOptions, type DiskRow, type MetricsChart } from './host-metrics-logic';
import { useHostMetricsScreen, type ProjectMetricsTarget } from './use-host-metrics';

const chartHeight = 140;

function ChartView({ chart }: { chart: MetricsChart }) {
	return (
		<HStack
			modifiers={[
				frame({ maxWidth: Infinity, minHeight: chartHeight, maxHeight: chartHeight }),
				accessibilityHidden(true)
			]}
		>
			<RNHostView>
				<View style={{ flex: 1, height: chartHeight }}>
					<StatsLineChart
						unit={chart.unit}
						height={chartHeight}
						series={chart.series.map((series) => ({
							values: series.values,
							color: systemColors[series.tint],
							fillOpacity: chart.filled ? 0.2 : undefined
						}))}
					/>
				</View>
			</RNHostView>
		</HStack>
	);
}

function ChartCard({ chart }: { chart: MetricsChart }) {
	return (
		<DashboardCardBackground cornerRadius={Radius.standard}>
			<VStack
				alignment="leading"
				spacing={8}
				modifiers={[padding({ all: 12 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
			>
				<HStack spacing={6}>
					<Image
						systemName={chart.systemImage as SFSymbol}
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							foregroundStyle(systemColors[chart.series[0]?.tint ?? 'blue'])
						]}
					/>
					<Text modifiers={[font({ textStyle: 'headline' })]}>{chart.title}</Text>
					<Spacer />
					<Text
						modifiers={[
							font({ textStyle: 'subheadline', weight: 'semibold' }),
							monospacedDigit(),
							lineLimit(1)
						]}
					>
						{chart.latest}
					</Text>
				</HStack>
				{chart.series.length > 1 ? (
					<HStack spacing={10}>
						{chart.series.map((series) => (
							<HStack key={series.name} spacing={4}>
								<Circle
									modifiers={[
										foregroundStyle(systemColors[series.tint]),
										frame({ width: 8, height: 8 })
									]}
								/>
								<Text
									modifiers={[
										font({ textStyle: 'caption2' }),
										foregroundStyle({ type: 'hierarchical', style: 'secondary' })
									]}
								>
									{series.name}
								</Text>
							</HStack>
						))}
					</HStack>
				) : null}
				<ChartView chart={chart} />
				{chart.summary ? (
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							monospacedDigit(),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' })
						]}
					>
						{chart.summary}
					</Text>
				) : null}
			</VStack>
		</DashboardCardBackground>
	);
}

function DisksCard({ disks }: { disks: DiskRow[] }) {
	return (
		<DashboardCardBackground cornerRadius={Radius.standard}>
			<VStack
				alignment="leading"
				spacing={10}
				modifiers={[padding({ all: 12 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}
			>
				<Text modifiers={[font({ textStyle: 'headline' })]}>Disks</Text>
				{disks.map((disk) => (
					<HStack key={disk.id} spacing={8}>
						<VStack alignment="leading" spacing={2}>
							<Text modifiers={[font({ textStyle: 'subheadline' }), lineLimit(1)]}>
								{disk.title}
							</Text>
							<Text
								modifiers={[
									font({ textStyle: 'caption' }),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' })
								]}
							>
								{disk.detail}
							</Text>
						</VStack>
						<Spacer />
						<Text
							modifiers={[
								font({ textStyle: 'subheadline', weight: 'semibold' }),
								monospacedDigit()
							]}
						>
							{`${Math.round(disk.percent)}%`}
						</Text>
					</HStack>
				))}
			</VStack>
		</DashboardCardBackground>
	);
}

export function HostMetricsScreen({ project }: { project?: ProjectMetricsTarget }) {
	const model = useHostMetricsScreen(project);
	const showsCharts = model.history !== undefined && !model.isEmpty;
	return (
		<>
			{!project ? (
				<Stack.Screen options={{ title: model.title, headerLargeTitleEnabled: false }} />
			) : null}
			<Host style={{ flex: 1 }}>
				<ScrollView
					modifiers={[refreshable(model.reload), background(colors.systemGroupedBackground)]}
				>
					<VStack spacing={16} modifiers={[padding({ all: 16 })]}>
						<Picker
							label="Range"
							selection={model.range}
							onSelectionChange={(value: MetricsRange) => model.setRange(value)}
							modifiers={[pickerStyle('segmented')]}
						>
							{metricsRangeOptions.map((option) => (
								<Text key={option.value} modifiers={[tag(option.value)]}>
									{option.title}
								</Text>
							))}
						</Picker>
						{model.errorMessage ? (
							<ErrorBanner
								message={model.errorMessage}
								severity="warning"
								retry={() => void model.reload()}
							/>
						) : null}
						{!model.available ? (
							<UnavailableView
								title="Metrics Unavailable"
								systemImage="chart.xyaxis.line"
								description="This agent doesn't record metrics history."
								fills={false}
								modifiers={[padding({ top: 48 })]}
							/>
						) : model.history === undefined ? (
							model.errorMessage === undefined ? (
								<VStack modifiers={[frame({ maxWidth: Infinity }), padding({ top: 48 })]}>
									<ArcaneLoadingViewSwiftUI label="Loading metrics…" fillsWidth />
								</VStack>
							) : null
						) : model.isEmpty ? (
							<UnavailableView
								title={model.isDisabled ? 'Metrics History Off' : 'No Samples Yet'}
								systemImage="chart.xyaxis.line"
								description={
									model.isDisabled
										? 'Turn on Metrics History in the agent’s Settings → Metrics.'
										: undefined
								}
								fills={false}
								modifiers={[padding({ top: 48 })]}
							/>
						) : null}
						{showsCharts && model.available ? (
							<VStack spacing={16}>
								<HStack>
									<Text
										modifiers={[
											font({ textStyle: 'subheadline', weight: 'semibold' }),
											foregroundStyle({ type: 'hierarchical', style: 'secondary' })
										]}
									>
										{model.rangeTitle}
									</Text>
									<Spacer />
								</HStack>
								{model.charts.map((chart) => (
									<ChartCard key={chart.id} chart={chart} />
								))}
								{model.disks.length > 0 ? <DisksCard disks={model.disks} /> : null}
							</VStack>
						) : null}
					</VStack>
				</ScrollView>
			</Host>
		</>
	);
}
