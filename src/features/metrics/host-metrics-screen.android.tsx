import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { indexedPoints } from '@/ui/charts/chart-math';
import { LineChart } from '@/ui/charts/line-chart';
import { ErrorBanner } from '@/ui/components/error-banner';
import { m3 } from '@/ui/components/material-colors';
import { DashboardCard } from '@/ui/components/surfaces';
import { m3Type } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';

import { statsAxisLabel } from '@/features/containers/container-stats-frame';
import { MaterialSegmentedButtons } from '@/features/images/security/material-segmented';

import { metricsRangeOptions, type DiskRow, type MetricsChart } from './host-metrics-logic';
import { useHostMetricsScreen, type ProjectMetricsTarget } from './use-host-metrics';

function ChartCard({ chart }: { chart: MetricsChart }) {
	return (
		<DashboardCard cornerRadius={Radius.standard} style={{ padding: 12, gap: 8 }}>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
				<Icon
					name={chart.systemImage}
					size={18}
					color={systemColors[chart.series[0]?.tint ?? 'blue']}
				/>
				<Text style={[m3Type.titleMedium, { color: colors.label, flex: 1 }]}>{chart.title}</Text>
				<Text
					numberOfLines={1}
					style={[m3Type.labelLarge, { color: colors.label, fontVariant: ['tabular-nums'] }]}
				>
					{chart.latest}
				</Text>
			</View>
			{chart.series.length > 1 ? (
				<View style={{ flexDirection: 'row', gap: 10 }}>
					{chart.series.map((series) => (
						<View key={series.name} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
							<View
								style={{
									width: 8,
									height: 8,
									borderRadius: 4,
									backgroundColor: systemColors[series.tint]
								}}
							/>
							<Text style={[m3Type.labelSmall, { color: colors.secondaryLabel }]}>
								{series.name}
							</Text>
						</View>
					))}
				</View>
			) : null}
			<LineChart
				height={140}
				formatTick={(value, step) => statsAxisLabel(value, step, chart.unit)}
				lines={chart.series.map((series) => ({
					id: series.name,
					tint: systemColors[series.tint],
					points: indexedPoints(series.values)
				}))}
			/>
			{chart.summary ? (
				<Text
					style={[
						m3Type.bodySmall,
						{ color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }
					]}
				>
					{chart.summary}
				</Text>
			) : null}
		</DashboardCard>
	);
}

function DisksCard({ disks }: { disks: DiskRow[] }) {
	return (
		<DashboardCard cornerRadius={Radius.standard} style={{ padding: 12, gap: 10 }}>
			<Text style={[m3Type.titleMedium, { color: colors.label }]}>Disks</Text>
			{disks.map((disk) => (
				<View key={disk.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
					<View style={{ flex: 1 }}>
						<Text numberOfLines={1} style={[m3Type.bodyMedium, { color: colors.label }]}>
							{disk.title}
						</Text>
						<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{disk.detail}</Text>
					</View>
					<Text style={[m3Type.labelLarge, { color: colors.label, fontVariant: ['tabular-nums'] }]}>
						{`${Math.round(disk.percent)}%`}
					</Text>
				</View>
			))}
		</DashboardCard>
	);
}

export function HostMetricsScreen({ project }: { project?: ProjectMetricsTarget }) {
	const model = useHostMetricsScreen(project);
	const [refreshing, setRefreshing] = useState(false);
	const showsCharts = model.available && model.history !== undefined && !model.isEmpty;
	return (
		<>
			{!project ? <Stack.Screen options={{ title: model.title }} /> : null}
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 16 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						colors={[m3.primary as string]}
						onRefresh={() => {
							setRefreshing(true);
							void model.reload().finally(() => setRefreshing(false));
						}}
					/>
				}
			>
				<MaterialSegmentedButtons
					options={metricsRangeOptions}
					selection={model.range}
					onSelect={model.setRange}
				/>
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
					/>
				) : model.history === undefined ? (
					model.errorMessage === undefined ? (
						<View style={{ paddingTop: 48 }}>
							<ArcaneLoadingView label="Loading metrics…" />
						</View>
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
					/>
				) : null}
				{showsCharts ? (
					<>
						<Text style={[m3Type.titleSmall, { color: colors.secondaryLabel }]}>
							{model.rangeTitle}
						</Text>
						{model.charts.map((chart) => (
							<ChartCard key={chart.id} chart={chart} />
						))}
						{model.disks.length > 0 ? <DisksCard disks={model.disks} /> : null}
					</>
				) : null}
			</ScrollView>
		</>
	);
}
