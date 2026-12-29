import {
	HStack,
	LabeledContent,
	List,
	Picker,
	ProgressView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	font,
	foregroundStyle,
	frame,
	listStyle,
	monospacedDigit,
	padding,
	pickerStyle,
	refreshable,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { formatShortDay } from '@/core/date-formatting';
import { systemColors } from '@/theme/colors';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { MeterSwiftUI } from '@/ui/charts/meter-swiftui';
import { useIsDark } from '@/ui/components/accessibility';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue } from '@/ui/components/glance-card';
import { Host } from '@/ui/host';

import { ChangeLabel } from './change-label';
import {
	riskDomain,
	riskZones,
	statText,
	TrendRanges,
	type TrendRange,
	type WeekComparison
} from './security-overview-logic';
import { usePatchPriority, type PatchPriorityModel } from './use-patch-priority';

const trendHeight = 240;
const secondaryStyle = { type: 'hierarchical', style: 'secondary' } as const;

function TrendSection({ model }: { model: PatchPriorityModel }) {
	const isDark = useIsDark();
	const { headline, points } = model;
	return (
		<Section>
			<VStack alignment="leading" spacing={14} modifiers={[padding({ vertical: 8 })]}>
				<Picker
					label="Range"
					selection={model.days}
					onSelectionChange={(value: TrendRange) => model.setDays(value)}
					modifiers={[pickerStyle('segmented')]}
				>
					{TrendRanges.map((range) => (
						<Text key={range.value} modifiers={[tag(range.value)]}>
							{range.title}
						</Text>
					))}
				</Picker>
				<VStack alignment="leading" spacing={0}>
					<BigValue value={{ amount: headline.amount }} size="page" caption={headline.band} />
					<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondaryStyle)]}>
						{headline.date}
					</Text>
				</VStack>
				{points.length > 1 ? (
					<LineChartSwiftUI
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
					<Text
						modifiers={[
							font({ textStyle: 'subheadline' }),
							foregroundStyle(secondaryStyle),
							frame({ maxWidth: Infinity, minHeight: 100 })
						]}
					>
						Trend appears after another daily snapshot.
					</Text>
				)}
			</VStack>
		</Section>
	);
}

function StatRow({ label, value }: { label: string; value: string }) {
	return (
		<LabeledContent label={label}>
			<Text modifiers={[monospacedDigit()]}>{value}</Text>
		</LabeledContent>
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
		<HStack spacing={10}>
			<Text
				modifiers={[
					font({ textStyle: 'caption' }),
					foregroundStyle(secondaryStyle),
					frame({ width: 76, alignment: 'leading' })
				]}
			>
				{label}
			</Text>
			<MeterSwiftUI fraction={fraction} tint={tint} height={8} />
			<Text
				modifiers={[
					font({ textStyle: 'footnote', design: 'rounded', weight: 'semibold' }),
					monospacedDigit(),
					frame({ minWidth: 40, alignment: 'trailing' })
				]}
			>
				{text}
			</Text>
		</HStack>
	);
}

function ComparisonRow({ metric }: { metric: WeekComparison }) {
	return (
		<VStack
			alignment="leading"
			spacing={6}
			modifiers={[
				padding({ vertical: 4 }),
				accessibilityElement('ignore'),
				accessibilityLabel(metric.accessibility)
			]}
		>
			<HStack>
				<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' })]}>
					{metric.label}
				</Text>
				<Spacer minLength={8} />
				{metric.change ? <ChangeLabel change={metric.change} /> : null}
			</HStack>
			<ComparisonBar label="Today" {...metric.now} tint={systemColors[metric.tint]} />
			<ComparisonBar label="7 days ago" {...metric.before} tint={systemColors.gray} />
		</VStack>
	);
}

export function PatchPriorityScreen() {
	const model = usePatchPriority();
	const { overview, error, stats, comparison } = model;
	return (
		<>
			<Stack.Screen options={{ title: 'Patch Priority', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
					{error ? (
						<Section>
							<ErrorBanner message={error} severity="warning" retry={() => void model.refresh()} />
						</Section>
					) : null}
					{overview ? (
						<>
							<TrendSection model={model} />
							{stats ? (
								<Section>
									<StatRow label="Highest" value={statText(stats.highest)} />
									<StatRow label="Lowest" value={statText(stats.lowest)} />
									<StatRow label="Average" value={String(stats.average)} />
								</Section>
							) : null}
							{comparison.length > 0 ? (
								<Section title="Past 7 Days">
									{comparison.map((metric) => (
										<ComparisonRow key={metric.id} metric={metric} />
									))}
								</Section>
							) : null}
						</>
					) : error ? null : (
						<Section>
							<HStack modifiers={[padding({ vertical: 24 })]}>
								<Spacer />
								<ProgressView />
								<Spacer />
							</HStack>
						</Section>
					)}
				</List>
			</Host>
		</>
	);
}
