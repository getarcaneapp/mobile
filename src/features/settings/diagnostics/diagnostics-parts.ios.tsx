import {
	Button,
	Capsule,
	Chart,
	Circle,
	HStack,
	LabeledContent,
	Rectangle,
	RNHostView,
	Spacer,
	Text,
	VStack,
	ZStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	background,
	buttonStyle,
	clipped,
	contentShape,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	onGeometryChange,
	padding,
	shapes,
	symbolEffect
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { AppToolbar } from '@/ui/app-toolbar';
import { useReduceMotion } from '@/ui/components/accessibility';
import { segmentGap, segmentWidths } from '@/ui/components/severity-bar.types';
import { Image } from '@/ui/components/swiftui-image';
import { hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { DashboardCardBackground } from '@/ui/components/swiftui-surfaces';
import { DisclosureChevron } from '@/ui/settings-row';

import {
	diagnosticsSections,
	diagnosticsStatusStyle,
	pauseBars,
	segmentSummary,
	type BarSegment,
	type DiagnosticRow,
	type DiagnosticsSection,
	type Measurement
} from './diagnostics-model';
import { diagnosticsStatus, type DiagnosticsStore } from './diagnostics-store';
import { LiveChart, type LiveChartProps } from './live-chart';
import { useDiagnosticsValue } from './use-diagnostics';

export const secondaryStyle = { type: 'hierarchical', style: 'secondary' } as const;
export const tertiaryStyle = { type: 'hierarchical', style: 'tertiary' } as const;

export function Card({
	children,
	onPress,
	label
}: {
	children: ReactNode;
	onPress?: () => void;
	label?: string;
}) {
	const card = (
		<DashboardCardBackground>
			<VStack
				alignment="leading"
				spacing={12}
				modifiers={[
					padding({ all: 16 }),
					frame({ maxWidth: Infinity, alignment: 'leading' }),
					contentShape(shapes.rectangle())
				]}
			>
				{children}
			</VStack>
		</DashboardCardBackground>
	);
	if (!onPress) return card;
	return (
		<Button
			onPress={onPress}
			modifiers={[buttonStyle('plain'), ...(label ? [accessibilityLabel(label)] : [])]}
		>
			{card}
		</Button>
	);
}

export function CardHeader({ section }: { section: DiagnosticsSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return (
		<HStack spacing={6}>
			<Image
				systemName={systemImage}
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					foregroundStyle(systemColors[tint]),
					frame({ width: 20, height: 20 })
				]}
			/>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					lineLimit(1),
					minimumScaleFactor(0.75)
				]}
			>
				{title}
			</Text>
			<Spacer minLength={4} />
			<DisclosureChevron />
		</HStack>
	);
}

export function BigValue({
	value,
	size = 'title',
	caption
}: {
	value: Measurement;
	size?: 'title' | 'largeTitle';
	caption?: string;
}) {
	const reduceMotion = useReduceMotion();
	return (
		<HStack
			alignment="firstTextBaseline"
			spacing={4}
			modifiers={[
				accessibilityElement('ignore'),
				accessibilityLabel([value.amount, value.unit, caption].filter((part) => !!part).join(' '))
			]}
		>
			<Text
				modifiers={[
					font({ textStyle: size, design: 'rounded', weight: 'semibold' }),
					foregroundStyle({ type: 'hierarchical', style: 'primary' }),
					lineLimit(1),
					minimumScaleFactor(0.6),
					contentTransition(reduceMotion ? 'identity' : 'numericText'),
					...motionAwareAnimation(Motion.state, hashKey(value.amount), reduceMotion)
				]}
			>
				{value.amount}
			</Text>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', design: 'rounded', weight: 'semibold' }),
					foregroundStyle(secondaryStyle),
					lineLimit(1)
				]}
			>
				{[value.unit, caption].filter((part) => !!part).join(' ') || ' '}
			</Text>
		</HStack>
	);
}

export function LiveChartView(props: LiveChartProps) {
	return (
		<HStack
			modifiers={[
				frame({ maxWidth: Infinity, minHeight: props.height, maxHeight: props.height }),
				accessibilityHidden(true)
			]}
		>
			<RNHostView>
				<View style={{ flex: 1, height: props.height }}>
					<LiveChart {...props} />
				</View>
			</RNHostView>
		</HStack>
	);
}

export function PauseChart({ pauses, height }: { pauses: readonly number[]; height: number }) {
	const tint = systemColors[diagnosticsSections.gc.tint];
	const bars = pauseBars(pauses);
	return (
		<HStack
			modifiers={[
				frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }),
				accessibilityHidden(true)
			]}
		>
			{bars.length > 0 ? (
				<Chart
					type="bar"
					showGrid={false}
					animate={false}
					barStyle={{ cornerRadius: height > 60 ? 4 : 2 }}
					data={bars.map((bar) => ({
						x: bar.id,
						y: bar.value,
						color: bar.isLatest ? tint : withOpacity(tint, 0.4)
					}))}
					modifiers={[accessibilityElement('ignore'), accessibilityHidden(true)]}
				/>
			) : (
				<Spacer />
			)}
		</HStack>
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
	const reduceMotion = useReduceMotion();
	const [width, setWidth] = useState(0);
	const visible = segments.filter((segment) => segment.value > 0);
	const widths = segmentWidths(
		visible.map((segment) => segment.value),
		width
	);
	return (
		<ZStack
			alignment="leading"
			modifiers={[
				frame({ height }),
				accessibilityElement('ignore'),
				accessibilityLabel(segmentSummary(segments)),
				...motionAwareAnimation(
					Motion.gauge,
					hashKey(widths.map((segment) => Math.round(segment)).join()),
					reduceMotion
				)
			]}
		>
			<Rectangle
				modifiers={[
					foregroundStyle('#00000000'),
					frame({ maxWidth: Infinity }),
					onGeometryChange((geometry) => setWidth(geometry.width))
				]}
			/>
			{width > 0 ? (
				<HStack
					spacing={segmentGap}
					modifiers={[frame({ width, height, alignment: 'leading' }), clipped()]}
				>
					{visible.length > 0 ? (
						visible.map((segment, index) => (
							<Capsule
								key={segment.id}
								modifiers={[
									foregroundStyle(segmentColor(segment)),
									frame({ width: widths[index] ?? 0 })
								]}
							/>
						))
					) : (
						<Capsule modifiers={[foregroundStyle('#8E8E9326')]} />
					)}
				</HStack>
			) : null}
		</ZStack>
	);
}

export function SegmentDot({ segment }: { segment: BarSegment }) {
	return (
		<Circle
			modifiers={[
				foregroundStyle(segmentColor(segment)),
				frame({ width: 9, height: 9 }),
				accessibilityHidden(true)
			]}
		/>
	);
}

export function SegmentLegend({ segments }: { segments: readonly BarSegment[] }) {
	const rows = segments.flatMap((_, index) =>
		index % 2 === 0 ? [segments.slice(index, index + 2)] : []
	);
	return (
		<VStack alignment="leading" spacing={8} modifiers={[accessibilityHidden(true)]}>
			{rows.map((row) => (
				<HStack key={row[0]?.id} spacing={16}>
					{row.map((segment) => (
						<HStack
							key={segment.id}
							spacing={6}
							modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
						>
							<SegmentDot segment={segment} />
							<Text
								modifiers={[
									font({ textStyle: 'footnote' }),
									foregroundStyle(secondaryStyle),
									lineLimit(1),
									minimumScaleFactor(0.8)
								]}
							>
								{segment.label}
							</Text>
							<Spacer minLength={4} />
							<Text
								modifiers={[
									font({ textStyle: 'footnote', weight: 'semibold' }),
									monospacedDigit(),
									lineLimit(1)
								]}
							>
								{segment.text}
							</Text>
						</HStack>
					))}
					{row.length === 1 ? <Spacer modifiers={[frame({ maxWidth: Infinity })]} /> : null}
				</HStack>
			))}
		</VStack>
	);
}

export function StatusPill({ store }: { store: DiagnosticsStore }) {
	const status = useDiagnosticsValue(store, diagnosticsStatus);
	const reduceMotion = useReduceMotion();
	const { title, tint } = diagnosticsStatusStyle[status];
	return (
		<HStack
			spacing={6}
			modifiers={[
				padding({ horizontal: 10, vertical: 5 }),
				background(withOpacity(systemColors[tint], 0.15), shapes.capsule()),
				accessibilityElement('ignore'),
				accessibilityLabel(title)
			]}
		>
			<Image
				key={status}
				systemName="circle.fill"
				modifiers={[
					font({ size: 7 }),
					foregroundStyle(systemColors[tint]),
					...(status === 'live' && !reduceMotion ? [symbolEffect({ effect: 'pulse' })] : [])
				]}
			/>
			<Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' })]}>{title}</Text>
		</HStack>
	);
}

export function ValueRows({ rows }: { rows: readonly DiagnosticRow[] }) {
	return (
		<>
			{rows.map((row) => (
				<LabeledContent key={row.label} label={row.label}>
					<Text modifiers={[monospacedDigit()]}>{row.value}</Text>
				</LabeledContent>
			))}
		</>
	);
}

export function PauseToolbar({ store }: { store: DiagnosticsStore }) {
	const accent = useAccentColor();
	const isPaused = useDiagnosticsValue(store, (s) => s.isPaused);
	return (
		<AppToolbar placement="right" tintColor={accent}>
			<Stack.Toolbar.Button
				icon={isPaused ? 'play.fill' : 'pause.fill'}
				accessibilityLabel={isPaused ? 'Resume' : 'Pause'}
				onPress={() => store.getState().setPaused(!isPaused)}
			/>
		</AppToolbar>
	);
}

export function StatusSymbol({ systemImage, tint }: { systemImage: string; tint: string }) {
	return (
		<Image
			systemName={systemImage as SFSymbol}
			modifiers={[
				font({ textStyle: 'subheadline', weight: 'semibold' }),
				foregroundStyle(tint),
				frame({ width: 22 }),
				accessibilityHidden(true)
			]}
		/>
	);
}
