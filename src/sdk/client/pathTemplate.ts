type TemplateSegment =
	| { kind: 'literal'; value: string }
	| { kind: 'param'; name: string; options?: readonly string[] }
	| { kind: 'rest'; required: boolean };

export type PathTemplate = readonly TemplateSegment[];
export type PathParams = Readonly<Record<string, string>>;

function parseSegment(segment: string): TemplateSegment {
	if (segment === '*') return { kind: 'rest', required: false };
	if (segment === '+') return { kind: 'rest', required: true };
	if (!segment.startsWith(':')) return { kind: 'literal', value: segment };
	const open = segment.indexOf('(');
	if (open < 0) return { kind: 'param', name: segment.slice(1) };
	return {
		kind: 'param',
		name: segment.slice(1, open),
		options: segment.slice(open + 1, -1).split('|')
	};
}

export function pathTemplate(template: string): PathTemplate {
	return template.split('/').map(parseSegment);
}

export function matchPath(
	template: PathTemplate,
	segments: readonly string[]
): PathParams | undefined {
	const params: Record<string, string> = {};
	for (const [index, expected] of template.entries()) {
		if (expected.kind === 'rest') {
			if (segments.length > index) params.rest = segments.slice(index).join('/');
			else if (expected.required) return undefined;
			return params;
		}
		const segment = segments[index];
		if (expected.kind === 'literal') {
			if (segment !== expected.value) return undefined;
			continue;
		}
		if (!segment || expected.options?.includes(segment) === false) return undefined;
		params[expected.name] = segment;
	}
	return segments.length === template.length ? params : undefined;
}

export function fillPath(template: PathTemplate, params: PathParams): string {
	return template
		.map((segment) => {
			if (segment.kind === 'literal') return segment.value;
			return params[segment.kind === 'rest' ? 'rest' : segment.name];
		})
		.filter((segment) => segment !== undefined)
		.join('/');
}
