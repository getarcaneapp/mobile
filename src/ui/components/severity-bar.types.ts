import { segmentTotal, type BarSegment } from '@/ui/charts/segmented-bar.types';

export type SeverityBarProps = {
	critical: number;
	high: number;
	medium: number;
	low: number;
	unknown: number;
};

const count = (value: number) => (Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0);

function segment(id: string, label: string, value: number, tint: BarSegment['tint']): BarSegment {
	return { id, label, value: count(value), text: String(count(value)), tint };
}

export function severitySegments(props: SeverityBarProps) {
	const segments = [
		segment('critical', 'Critical', props.critical, 'red'),
		segment('high', 'High', props.high, 'orange'),
		segment('medium', 'Med', props.medium, 'yellow'),
		segment('low', 'Low', props.low, 'blue'),
		segment('unknown', '?', props.unknown, 'gray')
	];
	const total = Math.min(segmentTotal(segments), Number.MAX_SAFE_INTEGER);
	const summary =
		total > 0
			? 'Vulnerabilities: ' +
				segments
					.filter((part) => part.value > 0)
					.map((part) => `${part.text} ${part.label}`)
					.join(', ')
			: 'No vulnerabilities';
	return { segments, total, summary };
}
