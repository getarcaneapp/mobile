type Point = readonly [number, number];
type Segment = { from: Point; to: Point; width: number; slope: number };

const round = (value: number) => Math.round(value * 10) / 10;

function jointTangent(before: Segment, after: Segment): number {
	if (before.slope * after.slope <= 0) return 0;
	return (
		(3 * (before.width + after.width)) /
		((2 * after.width + before.width) / before.slope +
			(after.width + 2 * before.width) / after.slope)
	);
}

export function monotonePath(points: readonly Point[]): string {
	const [first, ...rest] = points;
	if (!first) return '';
	let from = first;
	const segments = rest.map((to): Segment => {
		const width = to[0] - from[0];
		const segment = { from, to, width, slope: (to[1] - from[1]) / (width || 1) };
		from = to;
		return segment;
	});
	let path = `M${round(first[0])},${round(first[1])}`;
	segments.forEach((segment, index) => {
		const before = segments[index - 1];
		const after = segments[index + 1];
		const start = before ? jointTangent(before, segment) : segment.slope;
		const end = after ? jointTangent(segment, after) : segment.slope;
		const third = segment.width / 3;
		const [x0, y0] = segment.from;
		const [x1, y1] = segment.to;
		path += ` C${round(x0 + third)},${round(y0 + start * third)} ${round(x1 - third)},${round(y1 - end * third)} ${round(x1)},${round(y1)}`;
	});
	return path;
}
