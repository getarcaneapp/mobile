import { systemColors } from '@/theme/colors';
import { indexedPoints } from '@/ui/charts/chart-math';
import { LineChart } from '@/ui/charts/line-chart';

const lines = [
	{ name: 'Production', color: 'blue', base: 28, phase: 0 },
	{ name: 'Media', color: 'orange', base: 52, phase: 1.4 },
	{ name: 'Home', color: 'teal', base: 14, phase: 2.6 }
] as const;

const sampleDomain = [0, 100] as const;
const steps = Array.from({ length: 24 }, (_, step) => step);

export function SampleUsageChart({ height = 110 }: { height?: number }) {
	return (
		<LineChart
			height={height}
			domain={sampleDomain}
			lines={lines.map((line) => ({
				id: line.name,
				tint: systemColors[line.color],
				points: indexedPoints(steps.map((step) => line.base + 9 * Math.sin(step / 3 + line.phase)))
			}))}
		/>
	);
}
