import { Chart, HStack, LabeledContent, Spacer, Text } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	font,
	foregroundStyle,
	frame,
	monospacedDigit
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { GlanceCardHeader } from '@/ui/components/glance-card';
import { Image } from '@/ui/components/swiftui-image';

import {
	diagnosticsSections,
	pauseBars,
	type DiagnosticRow,
	type DiagnosticsSection
} from './diagnostics-model';
import type { DiagnosticsStore } from './diagnostics-store';
import { liveChartProps, type LiveChartProps } from './live-chart';
import { useDiagnosticsValue } from './use-diagnostics';

export const secondaryStyle = { type: 'hierarchical', style: 'secondary' } as const;
export const tertiaryStyle = { type: 'hierarchical', style: 'tertiary' } as const;

export function CardHeader({ section }: { section: DiagnosticsSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return (
		<GlanceCardHeader
			title={title}
			systemImage={systemImage}
			tint={systemColors[tint]}
			showsChevron
		/>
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
