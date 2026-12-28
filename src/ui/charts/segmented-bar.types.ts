import type { SystemColorName } from '@/theme/colors';

export type BarSegment = {
	id: string;
	label: string;
	value: number;
	text: string;
	tint: SystemColorName;
	opacity?: number;
	systemImage?: string;
};

export type SegmentedBarProps = {
	segments: readonly BarSegment[];
	height?: number;
	label?: string;
};

export function segmentTotal(segments: readonly BarSegment[]): number {
	return segments.reduce((sum, segment) => sum + segment.value, 0);
}

export function segmentSummary(segments: readonly BarSegment[]): string {
	return segments.map((segment) => `${segment.label} ${segment.text}`).join(', ');
}

export const segmentGap = 2;
const minimumSegmentWidth = 6;

export function segmentWidths(counts: number[], width: number, gap = segmentGap) {
	const visible = counts.filter((count) => count > 0);
	if (visible.length === 0 || width <= 0) return [];
	const available = Math.max(0, width - gap * (visible.length - 1));
	if (available <= minimumSegmentWidth * visible.length) {
		return visible.map(() => available / visible.length);
	}
	const pinned = new Set<number>();
	let widths = visible.map(() => 0);
	let changed = true;
	while (changed) {
		changed = false;
		const free = available - pinned.size * minimumSegmentWidth;
		const freeTotal = visible.reduce((sum, count, i) => (pinned.has(i) ? sum : sum + count), 0);
		widths = visible.map((count, i) =>
			pinned.has(i) ? minimumSegmentWidth : (free * count) / freeTotal
		);
		widths.forEach((w, i) => {
			if (!pinned.has(i) && w < minimumSegmentWidth) {
				pinned.add(i);
				changed = true;
			}
		});
	}
	return widths;
}
