function sorted(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sorted);
	if (value === null || typeof value !== 'object') return value;
	const entries = Object.entries(value).filter(([, entry]) => entry !== undefined);
	entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
	return Object.fromEntries(entries.map(([key, entry]) => [key, sorted(entry)]));
}

function block(open: string, close: string, items: string[], indent: string): string {
	if (items.length === 0) return open + close;
	return `${open}\n${indent}  ${items.join(`,\n${indent}  `)}\n${indent}${close}`;
}

function print(value: unknown, indent: string): string {
	const nested = `${indent}  `;
	if (Array.isArray(value))
		return block(
			'[',
			']',
			value.map((item) => print(item, nested)),
			indent
		);
	if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
	const fields = Object.entries(value).map(
		([key, entry]) => `${JSON.stringify(key)} : ${print(entry, nested)}`
	);
	return block('{', '}', fields, indent);
}

export const prettySortedJSON = (value: unknown): string => print(sorted(value), '');
