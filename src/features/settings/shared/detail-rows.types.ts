export type DetailRow = { label: string; value: string; stacked?: 'text' | 'code' };

export type DetailSection = { title: string; rows: DetailRow[] };

export function detailRow(
	label: string,
	value: string | undefined,
	stacked?: DetailRow['stacked']
): DetailRow {
	return value === undefined || value.trim() === ''
		? { label, value: 'Not set' }
		: { label, value, stacked };
}
