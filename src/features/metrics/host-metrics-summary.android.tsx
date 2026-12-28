import { Pressable, Text, View } from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { indexedPoints } from '@/ui/charts/chart-math';
import { LineChart } from '@/ui/charts/line-chart';
import { Radius } from '@/theme/tokens';
import { DashboardCard } from '@/ui/components/surfaces';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { statsAxisLabel } from '@/features/containers/container-stats-frame';

import { temperatureLevelTint } from './host-metrics-logic';
import type { HostMetricsSummaryProps } from './host-metrics-summary.types';
import { useHostMetricsSummary } from './use-host-metrics';

export function HostMetricsSummary({ environmentID, onOpen }: HostMetricsSummaryProps) {
	const model = useHostMetricsSummary(environmentID);
	if (!model.isVisible) return null;
	return (
		<View style={{ gap: 10 }}>
			<Text
				accessibilityRole="header"
				style={[m3Type.titleMedium, { color: colors.label, paddingLeft: 4 }]}
			>
				Metrics
			</Text>
			<DashboardCard cornerRadius={Radius.standard} style={{ overflow: 'hidden' }}>
				<Pressable
					onPress={onOpen}
					accessibilityRole="button"
					accessibilityLabel="Metrics history"
					android_ripple={{ color: colors.separator as string }}
					style={{ padding: 12, gap: 10 }}
				>
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
						{model.usage.map((chart) => (
							<View key={chart.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
								<View
									style={{
										width: 8,
										height: 8,
										borderRadius: 4,
										backgroundColor: systemColors[chart.series[0]?.tint ?? 'blue']
									}}
								/>
								<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
									{chart.title}
								</Text>
								<Text
									style={[
										m3Type.labelLarge,
										{ color: colors.label, fontVariant: ['tabular-nums'] }
									]}
								>
									{chart.latest}
								</Text>
							</View>
						))}
						<View style={{ flex: 1 }} />
						<Icon name="chevron.right" size={18} color={colors.secondaryLabel} />
					</View>
					{model.showsChart ? (
						<LineChart
							height={90}
							formatTick={(value, step) => statsAxisLabel(value, step, 'percent')}
							lines={model.usage.map((chart) => ({
								id: chart.id,
								tint: systemColors[chart.series[0]?.tint ?? 'blue'],
								points: indexedPoints(chart.series[0]?.values ?? [])
							}))}
						/>
					) : null}
					{model.temperatures.map((row) => (
						<View
							key={row.id}
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								paddingVertical: 8,
								borderTopWidth: 0.5,
								borderTopColor: colors.separator
							}}
						>
							<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, flex: 1 }]}>
								{row.label}
							</Text>
							<Text
								style={[
									m3Type.bodyMedium,
									{
										color: systemColors[temperatureLevelTint[row.level]],
										fontVariant: ['tabular-nums']
									}
								]}
							>
								{row.value}
							</Text>
						</View>
					))}
				</Pressable>
			</DashboardCard>
		</View>
	);
}
