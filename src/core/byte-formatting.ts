import { formatFileBytes } from '@/core/networking/remote-data-limits';

export function formatBytes(value: number): string {
	return value > 0 ? formatFileBytes(value) : '0 B';
}

export type Measurement = { amount: string; unit: string };

export function measureBytes(value: number): Measurement {
	const text = formatBytes(value);
	const space = text.lastIndexOf(' ');
	return space < 0
		? { amount: text, unit: '' }
		: { amount: text.slice(0, space), unit: text.slice(space + 1) };
}
