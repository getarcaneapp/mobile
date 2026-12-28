import { useState, type ReactElement, type ReactNode } from 'react';
import { Pressable, RefreshControl, Text, View, type ColorValue } from 'react-native';

import { colors, systemColors, withOpacity } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { segmentGap, segmentWidths } from '@/ui/components/severity-bar.types';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { AndroidToolbar, type AndroidToolbarItem } from '../shared/android-toolbar';
import {
	diagnosticsSections,
	diagnosticsStatusStyle,
	pauseBars,
	segmentSummary,
	type BarSegment,
	type DiagnosticsSection,
	type Measurement
} from './diagnostics-model';
import { diagnosticsStatus, type DiagnosticsStore } from './diagnostics-store';
import { useDiagnosticsValue } from './use-diagnostics';

const cardRadius = 28;

export function Card({
	children,
	onPress,
	label
}: {
	children: ReactNode;
	onPress?: () => void;
	label?: string;
}) {
	return (
		<View
			style={{
				flex: 1,
				borderRadius: cardRadius,
				overflow: 'hidden',
				backgroundColor: colors.secondarySystemGroupedBackground
			}}
		>
			<Pressable
				onPress={onPress}
				disabled={!onPress}
				accessibilityRole={onPress ? 'button' : undefined}
				accessibilityLabel={label}
				android_ripple={{ color: colors.separator as string }}
				style={{ padding: 20, gap: 14 }}
			>
				{children}
			</Pressable>
		</View>
	);
}

export function CardHeader({ section }: { section: DiagnosticsSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
			<Icon name={systemImage} size={20} color={systemColors[tint]} />
			<Text numberOfLines={1} style={[m3Type.titleSmall, { flex: 1, color: colors.label }]}>
				{title}
			</Text>
		</View>
	);
}

export function BigValue({
	value,
	size = 32,
	caption
}: {
	value: Measurement;
	size?: number;
	caption?: string;
}) {
	const suffix = [value.unit, caption].filter((part) => !!part).join(' ');
	return (
		<View
			accessible
			accessibilityLabel={`${value.amount} ${suffix}`.trim()}
			style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}
		>
			<Text
				numberOfLines={1}
				adjustsFontSizeToFit
				style={{ fontSize: size, lineHeight: size * 1.25, color: colors.label, flexShrink: 1 }}
			>
				{value.amount}
			</Text>
			{suffix ? (
				<Text numberOfLines={1} style={[m3Type.titleSmall, { color: colors.secondaryLabel }]}>
					{suffix}
				</Text>
			) : null}
		</View>
	);
}

export function PauseChart({ pauses, height }: { pauses: readonly number[]; height: number }) {
	const tint = systemColors[diagnosticsSections.gc.tint];
	const bars = pauseBars(pauses);
	const longest = bars.reduce((largest, bar) => Math.max(largest, bar.value), 0);
	return (
		<View
			importantForAccessibility="no-hide-descendants"
			style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: height > 60 ? 4 : 2 }}
		>
			{bars.map((bar) => (
				<View key={bar.id} style={{ flex: 1, alignItems: 'center' }}>
					<View
						style={{
							width: '100%',
							maxWidth: 24,
							height: longest > 0 ? Math.max(3, (bar.value / longest) * height) : 3,
							borderTopLeftRadius: 4,
							borderTopRightRadius: 4,
							backgroundColor: bar.isLatest ? tint : withOpacity(tint, 0.4)
						}}
					/>
				</View>
			))}
		</View>
	);
}

const segmentColor = (segment: BarSegment) =>
	withOpacity(systemColors[segment.tint], segment.opacity);

export function SegmentedBar({
	segments,
	height = 12
}: {
	segments: readonly BarSegment[];
	height?: number;
}) {
	const [width, setWidth] = useState(0);
	const visible = segments.filter((segment) => segment.value > 0);
	const widths = segmentWidths(
		visible.map((segment) => segment.value),
		width
	);
	return (
		<View
			accessible
			accessibilityLabel={segmentSummary(segments)}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			style={{ height, flexDirection: 'row', gap: segmentGap }}
		>
			{visible.length > 0 ? (
				visible.map((segment, index) => (
					<View
						key={segment.id}
						style={{
							width: widths[index] ?? 0,
							height,
							borderRadius: height / 2,
							backgroundColor: segmentColor(segment)
						}}
					/>
				))
			) : (
				<View style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: '#8E8E9326' }} />
			)}
		</View>
	);
}

export function SegmentDot({ segment }: { segment: BarSegment }) {
	return (
		<View
			style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: segmentColor(segment) }}
		/>
	);
}

export function SegmentLegend({ segments }: { segments: readonly BarSegment[] }) {
	return (
		<View
			importantForAccessibility="no-hide-descendants"
			style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 }}
		>
			{segments.map((segment) => (
				<View key={segment.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
					<SegmentDot segment={segment} />
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{segment.label}</Text>
					<Text
						style={[m3Type.labelMedium, { color: colors.label, fontVariant: ['tabular-nums'] }]}
					>
						{segment.text}
					</Text>
				</View>
			))}
		</View>
	);
}

export function StatusPill({ store, color }: { store: DiagnosticsStore; color: ColorValue }) {
	const status = useDiagnosticsValue(store, diagnosticsStatus);
	const { title, tint } = diagnosticsStatusStyle[status];
	return (
		<View
			accessible
			accessibilityLabel={title}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				height: 32,
				paddingHorizontal: 12,
				borderRadius: 16,
				borderWidth: 1,
				borderColor: color
			}}
		>
			<View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: systemColors[tint] }} />
			<Text style={[m3Type.labelLarge, { color }]}>{title}</Text>
		</View>
	);
}

export function DiagnosticsToolbar({
	store,
	showsPause,
	items = []
}: {
	store: DiagnosticsStore;
	showsPause: boolean;
	items?: AndroidToolbarItem[];
}) {
	const isPaused = useDiagnosticsValue(store, (s) => s.isPaused);
	const pause: AndroidToolbarItem = {
		kind: 'button',
		id: 'pause',
		icon: isPaused ? 'play.fill' : 'pause.fill',
		label: isPaused ? 'Resume' : 'Pause',
		onPress: () => store.getState().setPaused(!isPaused)
	};
	return <AndroidToolbar items={showsPause ? [pause, ...items] : items} />;
}

export function useRefreshControl(refresh: () => Promise<void>): ReactElement {
	const [refreshing, setRefreshing] = useState(false);
	return (
		<RefreshControl
			refreshing={refreshing}
			colors={[m3.primary as string]}
			onRefresh={() => {
				setRefreshing(true);
				void refresh().finally(() => setRefreshing(false));
			}}
		/>
	);
}
