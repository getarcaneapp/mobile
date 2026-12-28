import { Button, Chart, HStack, LabeledContent, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { AppToolbar } from '@/ui/app-toolbar';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { useReduceMotion } from '@/ui/components/accessibility';
import { Image } from '@/ui/components/swiftui-image';
import { hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { DashboardCardBackground } from '@/ui/components/swiftui-surfaces';
import { DisclosureChevron } from '@/ui/settings-row';

import {
	diagnosticsSections,
	pauseBars,
	type DiagnosticRow,
	type DiagnosticsSection,
	type Measurement
} from './diagnostics-model';
import type { DiagnosticsStore } from './diagnostics-store';
import { liveChartProps, type LiveChartProps } from './live-chart';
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
	return <LineChartSwiftUI {...liveChartProps(props)} />;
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
