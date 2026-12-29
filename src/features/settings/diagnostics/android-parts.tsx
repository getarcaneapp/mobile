import { systemColors } from '@/theme/colors';
import { LineChart } from '@/ui/charts/line-chart';
import { GlanceCardHeader } from '@/ui/components/glance-card';

import { AndroidToolbar, type AndroidToolbarItem } from '../shared/android-toolbar';
import { diagnosticsSections, type DiagnosticsSection } from './diagnostics-model';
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
