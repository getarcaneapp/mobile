import { Stack } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { formatCount } from '@/core/number-formatting';
import { colors, systemColors } from '@/theme/colors';
import { SegmentLegend, SegmentedBar } from '@/ui/charts/segmented-bar';
import { segmentTotal } from '@/ui/charts/segmented-bar.types';
import { ErrorBanner } from '@/ui/components/error-banner';
import { BigValue, GlanceCard } from '@/ui/components/glance-card';
import { m3 } from '@/ui/components/material-colors';
import { CardEntranceView } from '@/ui/components/motion-views';
import { RowIcon } from '@/ui/components/row-icon';
import { SkeletonRect, SkeletonShimmer } from '@/ui/components/skeleton';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListItem } from '@/ui/material/list';
import { useRefreshControl } from '@/ui/material/use-refresh-control';

import {
	connectionSegments,
	diagnosticsSections,
	formatUptime,
	heapSegments,
	hostFacts,
	leakedGoroutinesTitle,
	measureBytes,
	measurePause,
	type DiagnosticsSection
} from './diagnostics-model';
import { CardHeader, DiagnosticsToolbar, LiveChart, PauseChart } from './android-parts';
import type { DiagnosticsStore } from './diagnostics-store';
import {
	useDiagnosticsOverview,
	useDiagnosticsValue,
	useLivePoints,
	type DiagnosticsOverviewModel
} from './use-diagnostics';

type OpenSection = (section: DiagnosticsSection) => void;
type CardProps = { store: DiagnosticsStore; open: OpenSection };

const cardRadius = 28;
const tileChartHeight = 44;

function UptimeCard({ store }: { store: DiagnosticsStore }) {
	const runtime = useDiagnosticsValue(store, (s) => s.snapshot?.runtime);
	if (!runtime) return null;
	const uptime = formatUptime(runtime.uptimeSeconds);
	const ink = m3.onPrimaryContainer;
	return (
		<View
			style={{
				borderRadius: cardRadius,
				padding: 24,
				gap: 20,
				backgroundColor: m3.primaryContainer
			}}
		>
			<View accessible accessibilityLabel={`Uptime ${uptime}`} style={{ gap: 4 }}>
				<Text style={[m3Type.titleSmall, { color: ink }]}>Uptime</Text>
				<Text
					numberOfLines={1}
					adjustsFontSizeToFit
					style={{ fontSize: 45, lineHeight: 52, color: ink }}
				>
					{uptime}
				</Text>
			</View>
			<View style={{ flexDirection: 'row', gap: 12 }}>
				{hostFacts(runtime).map((fact) => (
					<View key={fact.label} accessible style={{ flex: 1, gap: 2 }}>
						<Text style={[m3Type.bodySmall, { color: ink }]}>{fact.label}</Text>
						<Text
							numberOfLines={1}
							adjustsFontSizeToFit
							style={[m3Type.titleSmall, { color: ink }]}
						>
							{fact.value}
						</Text>
					</View>
				))}
			</View>
		</View>
	);
}

function LeakBanner({ store, open }: CardProps) {
	const leaked = useDiagnosticsValue(store, (s) => s.snapshot?.runtime.leakedGoroutines ?? 0);
	if (leaked === 0) return null;
	return (
		<View
			style={{ borderRadius: cardRadius, overflow: 'hidden', backgroundColor: m3.errorContainer }}
		>
			<Pressable
				onPress={() => open('goroutines')}
				accessibilityRole="button"
				android_ripple={{ color: colors.separator as string }}
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 16,
					minHeight: 56,
					paddingHorizontal: 20
				}}
			>
				<Icon name="exclamationmark.triangle.fill" size={24} color={m3.onErrorContainer} />
				<Text style={[m3Type.titleSmall, { flex: 1, color: m3.onErrorContainer }]}>
					{leakedGoroutinesTitle(leaked)}
				</Text>
			</Pressable>
		</View>
	);
}

function MemoryCard({ store, open }: CardProps) {
	const memory = useDiagnosticsValue(store, (s) => s.snapshot?.memory);
	const points = useLivePoints(store, 'heapInUse');
	if (!memory) return null;
	const segments = heapSegments(memory);
	return (
		<GlanceCard onPress={() => open('memory')}>
			<CardHeader section="memory" />
			<BigValue value={measureBytes(memory.heapInuse)} caption="in use" />
			<LiveChart points={points} tint={systemColors.indigo} height={96} />
			<SegmentedBar segments={segments} />
			<SegmentLegend segments={segments} />
		</GlanceCard>
	);
}

function GoroutinesTile({ store, open }: CardProps) {
	const count = useDiagnosticsValue(store, (s) => s.snapshot?.runtime.goroutines ?? 0);
	const points = useLivePoints(store, 'goroutines');
	return (
		<GlanceCard onPress={() => open('goroutines')}>
			<CardHeader section="goroutines" />
			<BigValue value={{ amount: formatCount(count), unit: '' }} size="tile" />
			<LiveChart points={points} tint={systemColors.teal} height={tileChartHeight} />
		</GlanceCard>
	);
}

function PausesTile({ store, open }: CardProps) {
	const pauses = useDiagnosticsValue(store, (s) => s.snapshot?.gc.recentPausesNs);
	return (
		<GlanceCard onPress={() => open('gc')}>
			<CardHeader section="gc" />
			<BigValue value={measurePause(pauses?.[0])} size="tile" />
			<PauseChart pauses={pauses ?? []} height={tileChartHeight} />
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

function LinkRow({ section, open }: { section: DiagnosticsSection; open: OpenSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return (
		<MaterialListItem
			headline={title}
			leading={<RowIcon systemImage={systemImage} tint={systemColors[tint]} size={40} />}
			trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
			onPress={() => open(section)}
		/>
	);
}

function OverviewSkeleton() {
	return (
		<SkeletonShimmer>
			<View importantForAccessibility="no-hide-descendants" style={{ gap: 12 }}>
				<SkeletonRect height={176} cornerRadius={cardRadius} />
				<SkeletonRect height={280} cornerRadius={cardRadius} />
				<View style={{ flexDirection: 'row', gap: 12 }}>
					<View style={{ flex: 1 }}>
						<SkeletonRect height={150} cornerRadius={cardRadius} />
					</View>
					<View style={{ flex: 1 }}>
						<SkeletonRect height={150} cornerRadius={cardRadius} />
					</View>
				</View>
				<SkeletonRect height={150} cornerRadius={cardRadius} />
			</View>
		</SkeletonShimmer>
	);
}

function OverviewContent({ model }: { model: DiagnosticsOverviewModel }) {
	const { store, open, refresh } = model;
	const hasSnapshot = useDiagnosticsValue(store, (s) => s.snapshot !== undefined);
	const error = useDiagnosticsValue(store, (s) => s.snapshotError);
	return (
		<>
			{error ? (
				<ErrorBanner message={error} severity="warning" retry={() => void refresh()} />
			) : null}
			{hasSnapshot ? (
				<>
					<CardEntranceView id="diagnostics-uptime">
						<UptimeCard store={store} />
					</CardEntranceView>
					<LeakBanner store={store} open={open} />
					<CardEntranceView id="diagnostics-memory" index={1}>
						<MemoryCard store={store} open={open} />
					</CardEntranceView>
					<CardEntranceView
						id="diagnostics-tiles"
						index={2}
						style={{ flexDirection: 'row', gap: 12 }}
					>
						<GoroutinesTile store={store} open={open} />
						<PausesTile store={store} open={open} />
					</CardEntranceView>
					<CardEntranceView id="diagnostics-connections" index={3}>
						<ConnectionsCard store={store} open={open} />
					</CardEntranceView>
				</>
			) : error ? null : (
				<OverviewSkeleton />
			)}
			<View
				style={{
					borderRadius: cardRadius,
					overflow: 'hidden',
					backgroundColor: colors.secondarySystemGroupedBackground
				}}
			>
				<LinkRow section="actors" open={open} />
				<LinkRow section="logs" open={open} />
			</View>
		</>
	);
}

export function DiagnosticsDestination() {
	const model = useDiagnosticsOverview();
	const refreshControl = useRefreshControl(model.refresh);
	return (
		<>
			<Stack.Screen options={{ title: 'Diagnostics' }} />
			<DiagnosticsToolbar store={model.store} showsPause />
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 12 }}
				refreshControl={refreshControl}
			>
				<OverviewContent model={model} />
			</ScrollView>
		</>
	);
}
