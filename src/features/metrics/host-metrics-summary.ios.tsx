import {
	Button,
	Circle,
	Divider,
	HStack,
	RNHostView,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityHidden,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	monospacedDigit,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { DashboardCardBackground } from '@/ui/components/swiftui-surfaces';
import { DisclosureChevron } from '@/ui/settings-row';

import { StatsLineChart } from '@/features/containers/stats-chart';

import { temperatureLevelTint } from './host-metrics-logic';
import type { HostMetricsSummaryProps } from './host-metrics-summary.types';
import { useHostMetricsSummary } from './use-host-metrics';

const chartHeight = 90;

export function HostMetricsSummary({ environmentID, onOpen }: HostMetricsSummaryProps) {
	const model = useHostMetricsSummary(environmentID);
	if (!model.isVisible) return null;
	return (
		<VStack alignment="leading" spacing={10}>
			<Text modifiers={[font({ textStyle: 'headline' }), padding({ leading: 4 })]}>Metrics</Text>
			<Button
				onPress={onOpen}
				modifiers={[buttonStyle('plain'), accessibilityLabel('Metrics history')]}
			>
				<DashboardCardBackground cornerRadius={Radius.standard}>
					<VStack
						alignment="leading"
						spacing={10}
						modifiers={[
							padding({ all: 12 }),
							frame({ maxWidth: Infinity, alignment: 'leading' }),
							contentShape(shapes.rectangle())
						]}
					>
						<HStack spacing={12}>
							{model.usage.map((chart) => (
								<HStack key={chart.id} spacing={4}>
									<Circle
										modifiers={[
											foregroundStyle(systemColors[chart.series[0]?.tint ?? 'blue']),
											frame({ width: 8, height: 8 })
										]}
									/>
									<Text
										modifiers={[
											font({ textStyle: 'caption' }),
											foregroundStyle({ type: 'hierarchical', style: 'secondary' })
										]}
									>
										{chart.title}
									</Text>
									<Text
										modifiers={[
											font({ textStyle: 'subheadline', weight: 'semibold' }),
											monospacedDigit()
										]}
									>
										{chart.latest}
									</Text>
								</HStack>
							))}
							<Spacer />
							<DisclosureChevron />
						</HStack>
						{model.showsChart ? (
							<HStack
								modifiers={[
									frame({ maxWidth: Infinity, minHeight: chartHeight, maxHeight: chartHeight }),
									accessibilityHidden(true)
								]}
							>
								<RNHostView>
									<View style={{ flex: 1, height: chartHeight }}>
										<StatsLineChart
											unit="percent"
											height={chartHeight}
											series={model.usage.map((chart) => ({
												values: chart.series[0]?.values ?? [],
												color: systemColors[chart.series[0]?.tint ?? 'blue']
											}))}
										/>
									</View>
								</RNHostView>
							</HStack>
						) : null}
						{model.temperatures.length > 0 ? (
							<VStack spacing={0}>
								{model.temperatures.map((row) => (
									<VStack key={row.id} spacing={0}>
										<Divider />
										<HStack
											modifiers={[font({ textStyle: 'subheadline' }), padding({ vertical: 8 })]}
										>
											<Text
												modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}
											>
												{row.label}
											</Text>
											<Spacer />
											<Text
												modifiers={[
													monospacedDigit(),
													foregroundStyle(systemColors[temperatureLevelTint[row.level]])
												]}
											>
												{row.value}
											</Text>
										</HStack>
									</VStack>
								))}
							</VStack>
						) : null}
					</VStack>
				</DashboardCardBackground>
			</Button>
		</VStack>
	);
}
