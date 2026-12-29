import { View } from 'react-native';

import { systemColors, withOpacity } from '@/theme/colors';
import { LineChart } from '@/ui/charts/line-chart';
import { GlanceCardHeader } from '@/ui/components/glance-card';

import { AndroidToolbar, type AndroidToolbarItem } from '../shared/android-toolbar';
import { diagnosticsSections, pauseBars, type DiagnosticsSection } from './diagnostics-model';
import type { DiagnosticsStore } from './diagnostics-store';
import { liveChartProps, type LiveChartProps } from './live-chart';
import { useDiagnosticsValue } from './use-diagnostics';

export function CardHeader({ section }: { section: DiagnosticsSection }) {
	const { title, systemImage, tint } = diagnosticsSections[section];
	return <GlanceCardHeader title={title} systemImage={systemImage} tint={systemColors[tint]} />;
}

export function LiveChart(props: LiveChartProps) {
	return <LineChart {...liveChartProps(props)} />;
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
