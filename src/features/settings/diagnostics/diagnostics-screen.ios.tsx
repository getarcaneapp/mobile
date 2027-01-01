import { Divider, HStack, ScrollView, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	background,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	padding,
	refreshable
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { measureBytes } from '@/core/byte-formatting';
import { formatCount } from '@/core/number-formatting';
import { colors, systemColors } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal } from '@/ui/charts/segmented-bar.types';
import { useReduceMotion } from '@/ui/components/accessibility';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue, GlanceCard } from '@/ui/components/glance-card';
import { SkeletonRect, SkeletonShimmer } from '@/ui/components/skeleton';
import { CardEntrance, hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { Host } from '@/ui/host';

import {
	connectionSegments,
	formatUptime,
	heapSegments,
	hostFacts,
	type DiagnosticsSection
} from './diagnostics-model';
import { CardHeader, LiveChartView, PauseToolbar, secondaryStyle } from './diagnostics-parts';
import type { DiagnosticsStore } from './diagnostics-store';
import {
	useDiagnosticsOverview,
	useDiagnosticsValue,
	useMemoryPoints,
	type DiagnosticsOverviewModel
} from './use-diagnostics';

type OpenSection = (section: DiagnosticsSection) => void;
type CardProps = { store: DiagnosticsStore; open: OpenSection };

function UptimeCard({ store }: { store: DiagnosticsStore }) {
	const reduceMotion = useReduceMotion();
	const runtime = useDiagnosticsValue(store, (s) => s.snapshot?.runtime);
	if (!runtime) return null;
	const uptime = formatUptime(runtime.uptimeSeconds);
	return (
		<GlanceCard>
			<VStack
				alignment="leading"
				spacing={2}
				modifiers={[accessibilityElement('ignore'), accessibilityLabel(`Uptime ${uptime}`)]}
			>
				<Text
					modifiers={[
						font({ textStyle: 'subheadline', weight: 'semibold' }),
						foregroundStyle(secondaryStyle)
					]}
				>
					Uptime
				</Text>
				<Text
					modifiers={[
						font({ size: 48, design: 'rounded', weight: 'bold' }),
						lineLimit(1),
						minimumScaleFactor(0.5),
						contentTransition(reduceMotion ? 'identity' : 'numericText'),
						...motionAwareAnimation(Motion.state, hashKey(uptime), reduceMotion)
					]}
				>
					{uptime}
				</Text>
			</VStack>
			<Divider />
			<HStack alignment="top" spacing={12}>
				{hostFacts(runtime).map((fact) => (
					<VStack
						key={fact.label}
						alignment="leading"
						spacing={2}
						modifiers={[
							frame({ maxWidth: Infinity, alignment: 'leading' }),
							accessibilityElement('combine')
						]}
					>
						<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondaryStyle)]}>
							{fact.label}
						</Text>
						<Text
							modifiers={[
								font({ textStyle: 'subheadline', weight: 'semibold' }),
								lineLimit(1),
								minimumScaleFactor(0.7)
							]}
						>
							{fact.value}
						</Text>
					</VStack>
				))}
			</HStack>
		</GlanceCard>
	);
}

function MemoryCard({ store, open }: CardProps) {
	const memory = useDiagnosticsValue(store, (s) => s.snapshot?.memory);
	const points = useMemoryPoints(store);
	if (!memory) return null;
	const segments = heapSegments(memory);
	return (
		<GlanceCard onPress={() => open('memory')}>
			<CardHeader section="memory" />
			<BigValue value={measureBytes(memory.heapInuse)} caption="in use" />
			<LiveChartView points={points} tint={systemColors.indigo} height={96} />
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</GlanceCard>
	);
}

function ConnectionsCard({ store, open }: CardProps) {
	const counts = useDiagnosticsValue(store, (s) => s.snapshot?.websocket.snapshot);
	if (!counts) return null;
	const segments = connectionSegments(counts);
	return (
		<GlanceCard onPress={() => open('connections')}>
			<CardHeader section="connections" />
			<BigValue
				value={{ amount: formatCount(segmentTotal(segments)), unit: '' }}
				caption="active"
			/>
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</GlanceCard>
	);
}

function LogsCard({ open }: { open: OpenSection }) {
	return (
		<GlanceCard onPress={() => open('logs')}>
			<CardHeader section="logs" />
		</GlanceCard>
	);
}

function OverviewSkeleton() {
	return (
		<SkeletonShimmer>
			<VStack spacing={16} modifiers={[accessibilityHidden(true)]}>
				<SkeletonRect height={150} cornerRadius={Radius.card} />
				<SkeletonRect height={260} cornerRadius={Radius.card} />
				<SkeletonRect height={150} cornerRadius={Radius.card} />
			</VStack>
		</SkeletonShimmer>
	);
}

function OverviewContent({ model }: { model: DiagnosticsOverviewModel }) {
	const { store, open, refresh } = model;
	const hasSnapshot = useDiagnosticsValue(store, (s) => s.snapshot !== undefined);
	const error = useDiagnosticsValue(store, (s) => s.snapshotError);
	return (
		<VStack spacing={16} modifiers={[padding({ all: 16 })]}>
			{error ? (
				<ErrorBanner message={error} severity="warning" retry={() => void refresh()} />
			) : null}
			{hasSnapshot ? (
				<>
					<CardEntrance id="diagnostics-uptime">
						<UptimeCard store={store} />
					</CardEntrance>
					<CardEntrance id="diagnostics-memory" index={1}>
						<MemoryCard store={store} open={open} />
					</CardEntrance>
					<CardEntrance id="diagnostics-connections" index={2}>
						<ConnectionsCard store={store} open={open} />
					</CardEntrance>
				</>
			) : error ? null : (
				<OverviewSkeleton />
			)}
			<LogsCard open={open} />
		</VStack>
	);
}

export function DiagnosticsDestination() {
	const model = useDiagnosticsOverview();
	return (
		<>
			<Stack.Screen options={{ title: 'Diagnostics', headerLargeTitleEnabled: false }} />
			<PauseToolbar store={model.store} />
			<Host style={{ flex: 1 }}>
				<ScrollView
					modifiers={[refreshable(model.refresh), background(colors.systemGroupedBackground)]}
				>
					<OverviewContent model={model} />
				</ScrollView>
			</Host>
		</>
	);
}
