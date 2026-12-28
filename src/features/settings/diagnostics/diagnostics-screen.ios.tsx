import { Button, Divider, HStack, ScrollView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	background,
	buttonStyle,
	contentShape,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	padding,
	refreshable,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { colors, systemColors, withOpacity } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { ErrorBanner } from '@/ui/components/error-banner';
import { RowIcon } from '@/ui/components/row-icon';
import { SkeletonRect, SkeletonShimmer } from '@/ui/components/skeleton';
import { CardEntrance, hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { Host } from '@/ui/host';
import { DisclosureChevron } from '@/ui/settings-row';

import {
	connectionSegments,
	diagnosticsSections,
	formatCount,
	formatUptime,
	heapSegments,
	hostFacts,
	leakedGoroutinesTitle,
	measureBytes,
	measurePause,
	segmentTotal,
	type DiagnosticsSection
} from './diagnostics-model';
import {
	BigValue,
	Card,
	CardHeader,
	LiveChartView,
	PauseChart,
	PauseToolbar,
	secondaryStyle,
	SegmentedBar,
	SegmentLegend,
	StatusPill,
	StatusSymbol
} from './diagnostics-parts';
import type { DiagnosticsStore } from './diagnostics-store';
import {
	useDiagnosticsOverview,
	useDiagnosticsValue,
	useLivePoints,
	type DiagnosticsOverviewModel
} from './use-diagnostics';

type OpenSection = (section: DiagnosticsSection) => void;
type CardProps = { store: DiagnosticsStore; open: OpenSection };

const tileChartHeight = 44;

function UptimeCard({ store }: { store: DiagnosticsStore }) {
	const reduceMotion = useReduceMotion();
	const runtime = useDiagnosticsValue(store, (s) => s.snapshot?.runtime);
	if (!runtime) return null;
	const uptime = formatUptime(runtime.uptimeSeconds);
	return (
		<Card>
			<HStack alignment="top">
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
				<Spacer minLength={8} />
				<StatusPill store={store} />
			</HStack>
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
		</Card>
	);
}

function LeakBanner({ store, open }: CardProps) {
	const leaked = useDiagnosticsValue(store, (s) => s.snapshot?.runtime.leakedGoroutines ?? 0);
	if (leaked === 0) return null;
	return (
		<Button onPress={() => open('goroutines')} modifiers={[buttonStyle('plain')]}>
			<HStack
				spacing={10}
				modifiers={[
					padding({ horizontal: 16, vertical: 14 }),
					frame({ maxWidth: Infinity }),
					background(
						withOpacity(systemColors.orange, 0.15),
						shapes.roundedRectangle({
							cornerRadius: Radius.card,
							roundedCornerStyle: 'continuous'
						})
					),
					contentShape(shapes.rectangle())
				]}
			>
				<StatusSymbol systemImage="exclamationmark.triangle.fill" tint={systemColors.orange} />
				<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' })]}>
					{leakedGoroutinesTitle(leaked)}
				</Text>
				<Spacer minLength={8} />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function MemoryCard({ store, open }: CardProps) {
	const memory = useDiagnosticsValue(store, (s) => s.snapshot?.memory);
	const points = useLivePoints(store, 'heapInUse');
	if (!memory) return null;
	const segments = heapSegments(memory);
	return (
		<Card onPress={() => open('memory')}>
			<CardHeader section="memory" />
			<BigValue value={measureBytes(memory.heapInuse)} caption="in use" />
			<LiveChartView points={points} tint={systemColors.indigo} height={96} />
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</Card>
	);
}

function GoroutinesTile({ store, open }: CardProps) {
	const count = useDiagnosticsValue(store, (s) => s.snapshot?.runtime.goroutines ?? 0);
	const points = useLivePoints(store, 'goroutines');
	return (
		<Card onPress={() => open('goroutines')}>
			<CardHeader section="goroutines" />
			<BigValue value={{ amount: formatCount(count), unit: '' }} />
			<LiveChartView points={points} tint={systemColors.teal} height={tileChartHeight} />
		</Card>
	);
}

function PausesTile({ store, open }: CardProps) {
	const pauses = useDiagnosticsValue(store, (s) => s.snapshot?.gc.recentPausesNs);
	return (
		<Card onPress={() => open('gc')}>
			<CardHeader section="gc" />
			<BigValue value={measurePause(pauses?.[0])} />
			<PauseChart pauses={pauses ?? []} height={tileChartHeight} />
		</Card>
	);
}

function ConnectionsCard({ store, open }: CardProps) {
	const counts = useDiagnosticsValue(store, (s) => s.snapshot?.websocket.snapshot);
	if (!counts) return null;
	const segments = connectionSegments(counts);
	return (
		<Card onPress={() => open('connections')}>
			<CardHeader section="connections" />
			<BigValue
				value={{ amount: formatCount(segmentTotal(segments)), unit: '' }}
				caption="active"
			/>
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</Card>
	);
}

function LinkRow({ section, open }: { section: DiagnosticsSection; open: OpenSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return (
		<Button onPress={() => open(section)} modifiers={[buttonStyle('plain')]}>
			<HStack
				spacing={12}
				modifiers={[frame({ maxWidth: Infinity }), contentShape(shapes.rectangle())]}
			>
				<RowIcon systemImage={systemImage} tint={systemColors[tint]} size={32} />
				<Text>{title}</Text>
				<Spacer minLength={8} />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function OverviewSkeleton() {
	return (
		<SkeletonShimmer>
			<VStack spacing={16} modifiers={[accessibilityHidden(true)]}>
				<SkeletonRect height={150} cornerRadius={Radius.card} />
				<SkeletonRect height={260} cornerRadius={Radius.card} />
				<HStack spacing={16}>
					<SkeletonRect height={140} cornerRadius={Radius.card} />
					<SkeletonRect height={140} cornerRadius={Radius.card} />
				</HStack>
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
					<LeakBanner store={store} open={open} />
					<CardEntrance id="diagnostics-memory" index={1}>
						<MemoryCard store={store} open={open} />
					</CardEntrance>
					<CardEntrance id="diagnostics-tiles" index={2}>
						<HStack spacing={16}>
							<GoroutinesTile store={store} open={open} />
							<PausesTile store={store} open={open} />
						</HStack>
					</CardEntrance>
					<CardEntrance id="diagnostics-connections" index={3}>
						<ConnectionsCard store={store} open={open} />
					</CardEntrance>
				</>
			) : error ? null : (
				<OverviewSkeleton />
			)}
			<Card>
				<LinkRow section="actors" open={open} />
				<Divider />
				<LinkRow section="logs" open={open} />
			</Card>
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
