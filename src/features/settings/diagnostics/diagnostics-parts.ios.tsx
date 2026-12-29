import { accessibilityHidden, font, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import type { SFSymbol } from 'sf-symbols-typescript';

import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { LineChartSwiftUI } from '@/ui/charts/line-chart-swiftui';
import { GlanceCardHeader } from '@/ui/components/glance-card';
import { Image } from '@/ui/components/swiftui-image';

import { diagnosticsSections, type DiagnosticsSection } from './diagnostics-model';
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
