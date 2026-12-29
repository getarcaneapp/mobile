import type { BarSegment } from './segmented-bar.types';

export type ColumnChartProps = {
	columns: readonly BarSegment[];
	height: number;
	onSelect?: (id: string) => void;
};

export const columnWidth = 28;
export const columnRadius = 6;
const minimumColumnHeight = 5;
const emptyColumnHeight = 3;

export function columnHeights(values: readonly number[], height: number): number[] {
	const largest = values.reduce((high, value) => Math.max(high, value), 0);
	return values.map((value) =>
		value > 0
			? Math.max(minimumColumnHeight, (value / largest) * height)
			: Math.min(emptyColumnHeight, height)
	);
}
