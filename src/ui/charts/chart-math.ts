export type ChartPoint = { timestamp: number; value: number };

export type ChartLine = { id: string; tint: string; points: readonly ChartPoint[] };

export type ChartDomain = 'fit' | 'zero' | readonly [low: number, high: number];

export type ChartZone = { low: number; high: number; label: string; tint: string };

export type ChartScale = { low: number; high: number; step: number; ticks: number[] };

export type ChartWindow = { start: number; length: number };

const minimumLiveWindowMs = 6_000;
const liveStepMs = 2_000;

export function indexedPoints(values: readonly number[]): ChartPoint[] {
	return values.map((value, index) => ({ timestamp: index, value }));
}

function niceStep(rough: number): number {
	const magnitude = 10 ** Math.floor(Math.log10(rough));
	return (
		[1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((step) => step >= rough) ??
		10 * magnitude
	);
}

function steppedScale(first: number, last: number, step: number): ChartScale {
	const ticks = Array.from({ length: last - first + 1 }, (_, index) =>
		Number(((first + index) * step).toPrecision(12))
	);
	return { low: ticks[0] ?? 0, high: ticks.at(-1) ?? step, step, ticks };
}

export function chartScale(values: readonly number[], domain: ChartDomain): ChartScale {
	if (typeof domain !== 'string') {
		const [low, high] = domain;
		const step = (high - low) / 2;
		return { low, high, step, ticks: [low, low + step, high] };
	}
	const finite = values.filter((value) => Number.isFinite(value));
	const largest = finite.reduce((high, value) => Math.max(high, value), 0);
	if (domain === 'zero') {
		if (largest <= 0) return steppedScale(0, 1, 1);
		const step = niceStep(largest / 3);
		return steppedScale(0, Math.ceil(largest / step - 1e-9), step);
	}
	const smallest = finite.reduce((low, value) => Math.min(low, value), largest);
	const span = Math.max(largest - smallest, largest * 0.1, 1);
	const middle = (smallest + largest) / 2;
	const step = niceStep((span * 1.3) / 3);
	const first = Math.max(0, Math.floor((middle - span * 0.65) / step));
	return steppedScale(first, Math.max(first + 1, Math.ceil((middle + span * 0.65) / step)), step);
}

export function chartWindow(lines: readonly ChartLine[], liveWindowMs?: number): ChartWindow {
	const starts = lines.flatMap((line) => line.points[0]?.timestamp ?? []);
	const ends = lines.flatMap((line) => line.points.at(-1)?.timestamp ?? []);
	if (starts.length === 0) return { start: 0, length: 1 };
	const first = Math.min(...starts);
	const newest = Math.max(...ends);
	if (liveWindowMs === undefined) return { start: first, length: Math.max(newest - first, 1) };
	const end = lines.length > 1 ? Math.floor(newest / liveStepMs) * liveStepMs : newest;
	const length = Math.min(Math.max(end - first, minimumLiveWindowMs), liveWindowMs);
	return { start: end - length, length };
}

export function lineFillOpacity(lineCount: number): number {
	if (lineCount === 1) return 0.24;
	return lineCount === 2 ? 0.12 : 0;
}

export type TimeLabel = { fraction: number; text: string };

export function timeLabels(
	{ start, length }: ChartWindow,
	format: (timestamp: number) => string
): TimeLabel[] {
	return [1 / 6, 1 / 2, 5 / 6]
		.map((fraction) => ({ fraction, text: format(start + fraction * length) }))
		.filter((label, index, labels) => label.text !== labels[index - 1]?.text);
}

export function nearestIndex(positions: readonly number[], target: number): number {
	return positions.reduce(
		(nearest, position, index) =>
			Math.abs(position - target) < Math.abs((positions[nearest] ?? Infinity) - target)
				? index
				: nearest,
		0
	);
}
