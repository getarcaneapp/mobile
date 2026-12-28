import type { ChartPoint } from '@/ui/charts/chart-math';
import type { LineChartProps } from '@/ui/charts/line-chart';

import { liveWindowMs } from './diagnostics-model';

export type LiveChartProps = {
	points: readonly ChartPoint[];
	tint: string;
	height: number;
	formatTick?: (value: number) => string;
};

export function liveChartProps({
	points,
	tint,
	height,
	formatTick
}: LiveChartProps): LineChartProps {
	return {
		lines: [{ id: 'history', tint, points }],
		height,
		domain: 'fit',
		formatTick,
		liveWindowMs
	};
}
