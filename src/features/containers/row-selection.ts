import { useMemo, useState } from 'react';

type Row = { id: string };

export function visibleSelection(chosen: string[], rows: readonly Row[]): string[] {
	if (chosen.length === 0) return chosen;
	const ids = new Set(rows.map((row) => row.id));
	return chosen.filter((id) => ids.has(id));
}

export function useRowSelection(rows: readonly Row[]) {
	const [chosen, setSelection] = useState<string[]>([]);
	const selection = useMemo(() => visibleSelection(chosen, rows), [chosen, rows]);
	return [selection, setSelection] as const;
}
