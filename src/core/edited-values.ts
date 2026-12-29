export function keepEdits<Values extends object>(
	values: Values,
	original: Values,
	loaded: Values
): Values {
	const next = { ...loaded };
	for (const key of Object.keys(loaded) as (keyof Values)[])
		if (!Object.is(values[key], original[key])) next[key] = values[key];
	return next;
}

type Entries = Readonly<Record<string, string | boolean | undefined>>;

export function sameEntries(a: Entries, b: Entries): boolean {
	return Object.keys({ ...a, ...b }).every((key) => (a[key] || false) === (b[key] || false));
}
