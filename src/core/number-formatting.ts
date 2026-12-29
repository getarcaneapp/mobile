const countFormatter = new Intl.NumberFormat();
const percentFormatter = new Intl.NumberFormat(undefined, {
	style: 'percent',
	maximumFractionDigits: 0
});

export function formatCount(value: number): string {
	return countFormatter.format(value);
}

export function formatPercent(fraction: number): string {
	if (fraction > 0 && fraction < 0.01) return `<${percentFormatter.format(0.01)}`;
	if (fraction > 0.99 && fraction < 1) return `>${percentFormatter.format(0.99)}`;
	return percentFormatter.format(fraction);
}
