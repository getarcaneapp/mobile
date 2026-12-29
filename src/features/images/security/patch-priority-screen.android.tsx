import { Stack } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { formatShortDay } from '@/core/date-formatting';
import { M3Section, ValueRow } from '@/features/settings/shared/android-material';
import { colors, systemColors } from '@/theme/colors';
import { LineChart } from '@/ui/charts/line-chart';
import { Meter } from '@/ui/charts/meter';
import { useIsDark } from '@/ui/components/accessibility';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue } from '@/ui/components/glance-card';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { useRefreshControl } from '@/ui/material/use-refresh-control';

import { ChangeLabel } from './change-label';
import { MaterialSegmentedButtons } from './material-segmented';
import {
	riskDomain,
	riskZones,
	statText,
	TrendRanges,
	type WeekComparison
} from './security-overview-logic';
import { usePatchPriority, type PatchPriorityModel } from './use-patch-priority';

const trendHeight = 240;

function TrendSection({ model }: { model: PatchPriorityModel }) {
	const isDark = useIsDark();
	const { headline, points } = model;
	return (
		<M3Section>
			<View style={{ padding: 20, gap: 16 }}>
				<MaterialSegmentedButtons
					options={TrendRanges}
					selection={model.days}
					onSelect={model.setDays}
				/>
				<View>
					<BigValue value={{ amount: headline.amount }} size="page" caption={headline.band} />
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>{headline.date}</Text>
				</View>
				{points.length > 1 ? (
					<LineChart
						lines={[{ id: 'risk', tint: isDark ? '#FFFFFF' : '#000000', points }]}
						height={trendHeight}
						domain={riskDomain}
						zones={riskZones()}
						showsTime
						formatTime={formatShortDay}
						onScrub={model.setScrubbed}
						label={`Patch priority over ${model.days} days`}
					/>
				) : (
					<View style={{ minHeight: 100, alignItems: 'center', justifyContent: 'center' }}>
						<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
							Trend appears after another daily snapshot.
						</Text>
					</View>
				)}
			</View>
		</M3Section>
	);
}

function ComparisonBar({
	label,
	fraction,
	text,
	tint
}: {
	label: string;
	fraction: number;
	text: string;
	tint: string;
}) {
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
			<Text style={[m3Type.bodySmall, { width: 80, color: colors.secondaryLabel }]}>{label}</Text>
			<View style={{ flex: 1 }}>
				<Meter fraction={fraction} tint={tint} height={8} />
			</View>
			<Text
				style={[
					m3Type.labelLarge,
					{
						minWidth: 40,
						textAlign: 'right',
						color: colors.label,
						fontVariant: ['tabular-nums']
					}
				]}
			>
				{text}
			</Text>
		</View>
	);
}

function ComparisonRow({ metric }: { metric: WeekComparison }) {
	return (
		<View
			accessible
			accessibilityLabel={metric.accessibility}
			style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}
		>
			<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
				<Text style={[m3Type.titleSmall, { flex: 1, color: colors.label }]}>{metric.label}</Text>
				{metric.change ? <ChangeLabel change={metric.change} /> : null}
			</View>
			<ComparisonBar label="Today" {...metric.now} tint={systemColors[metric.tint]} />
			<ComparisonBar label="7 days ago" {...metric.before} tint={systemColors.gray} />
		</View>
	);
}

export function PatchPriorityScreen() {
	const model = usePatchPriority();
	const refreshControl = useRefreshControl(model.refresh);
	const { overview, error, stats, comparison } = model;
	return (
		<>
			<Stack.Screen options={{ title: 'Patch Priority' }} />
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 32 }}
				refreshControl={refreshControl}
			>
				{error ? (
					<View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
						<ErrorBanner message={error} severity="warning" retry={() => void model.refresh()} />
					</View>
				) : null}
				{overview ? (
					<>
						<TrendSection model={model} />
						{stats ? (
							<M3Section>
								<ValueRow title="Highest" value={statText(stats.highest)} />
								<ValueRow title="Lowest" value={statText(stats.lowest)} />
								<ValueRow title="Average" value={String(stats.average)} />
							</M3Section>
						) : null}
						{comparison.length > 0 ? (
							<M3Section title="Past 7 days">
								{comparison.map((metric) => (
									<ComparisonRow key={metric.id} metric={metric} />
								))}
							</M3Section>
						) : null}
					</>
				) : error ? null : (
					<View style={{ paddingVertical: 48, alignItems: 'center' }}>
						<ActivityIndicator color={m3.primary as string} />
					</View>
				)}
			</ScrollView>
		</>
	);
}
