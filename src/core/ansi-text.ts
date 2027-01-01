import type { SystemColorName } from '@/theme/colors';

export type AnsiColor = SystemColorName | `#${string}`;

export type AnsiSpan = {
	text: string;
	color?: AnsiColor;
	isBold?: boolean;
	isDim?: boolean;
	isItalic?: boolean;
	isUnderlined?: boolean;
};

export type AnsiText = { text: string; spans?: AnsiSpan[] };

type AnsiStyle = Omit<AnsiSpan, 'text'>;

const escape = String.fromCharCode(0x1b);
const bell = String.fromCharCode(0x07);
const sequence = new RegExp(
	[
		`${escape}\\[([0-9;:]*)m`,
		`${escape}\\[[0-?]*[ -/]*(?:[@-~]|$)`,
		`${escape}\\][^${bell}${escape}]*(?:${bell}|${escape}\\\\|$)`,
		`${escape}[ -/]*(?:[0-~]|$)`,
		'\\r'
	].join('|'),
	'g'
);

const palette: readonly (AnsiColor | undefined)[] = [
	undefined,
	'red',
	'green',
	'yellow',
	'blue',
	'purple',
	'cyan',
	undefined,
	'gray',
	'red',
	'green',
	'yellow',
	'blue',
	'purple',
	'cyan',
	undefined
];

const cubeLevels = [0, 95, 135, 175, 215, 255] as const;

function hex(...channels: number[]): AnsiColor {
	return `#${channels
		.map((channel) => Math.min(Math.max(channel, 0), 255).toString(16).padStart(2, '0'))
		.join('')}`;
}

function indexedColor(index: number): AnsiColor | undefined {
	if (index < 16) return palette[index];
	if (index > 255) return undefined;
	if (index >= 232) {
		const level = 8 + (index - 232) * 10;
		return hex(level, level, level);
	}
	const cube = index - 16;
	return hex(
		cubeLevels[Math.floor(cube / 36)] ?? 0,
		cubeLevels[Math.floor(cube / 6) % 6] ?? 0,
		cubeLevels[cube % 6] ?? 0
	);
}

function extendedColor(codes: readonly number[], at: number) {
	if (codes[at + 1] === 5) return { color: indexedColor(codes[at + 2] ?? 0), length: 3 };
	if (codes[at + 1] === 2)
		return { color: hex(codes[at + 2] ?? 0, codes[at + 3] ?? 0, codes[at + 4] ?? 0), length: 5 };
	return { color: undefined, length: 1 };
}

function restyled(current: AnsiStyle, parameters: string): AnsiStyle {
	const codes = parameters.split(/[;:]/).map(Number);
	let style = current;
	for (let index = 0; index < codes.length; index += 1) {
		const code = codes[index] ?? 0;
		if (code === 0) style = {};
		else if (code === 1) style = { ...style, isBold: true };
		else if (code === 2) style = { ...style, isDim: true };
		else if (code === 3) style = { ...style, isItalic: true };
		else if (code === 4) style = { ...style, isUnderlined: true };
		else if (code === 22) style = { ...style, isBold: undefined, isDim: undefined };
		else if (code === 23) style = { ...style, isItalic: undefined };
		else if (code === 24) style = { ...style, isUnderlined: undefined };
		else if (code >= 30 && code <= 37) style = { ...style, color: palette[code - 30] };
		else if (code >= 90 && code <= 97) style = { ...style, color: palette[code - 82] };
		else if (code === 39) style = { ...style, color: undefined };
		else if (code === 38 || code === 48) {
			const { color, length } = extendedColor(codes, index);
			if (code === 38) style = { ...style, color };
			index += length - 1;
		}
	}
	return style;
}

const isStyled = (style: AnsiStyle) => Object.values(style).some((value) => value !== undefined);

const sameStyle = (a: AnsiStyle, b: AnsiStyle) =>
	a.color === b.color &&
	a.isBold === b.isBold &&
	a.isDim === b.isDim &&
	a.isItalic === b.isItalic &&
	a.isUnderlined === b.isUnderlined;

const hasSequences = (input: string) => input.includes(escape) || input.includes('\r');

export function stripAnsi(input: string): string {
	return hasSequences(input) ? input.replace(sequence, '') : input;
}

export function parseAnsi(input: string): AnsiText {
	if (!hasSequences(input)) return { text: input };
	const spans: AnsiSpan[] = [];
	let style: AnsiStyle = {};
	let from = 0;
	const append = (text: string) => {
		if (text === '') return;
		const last = spans.at(-1);
		if (last && sameStyle(last, style)) last.text += text;
		else spans.push({ ...style, text });
	};
	for (const match of input.matchAll(sequence)) {
		append(input.slice(from, match.index));
		from = match.index + match[0].length;
		if (match[1] !== undefined) style = restyled(style, match[1]);
	}
	append(input.slice(from));
	const text = spans.map((span) => span.text).join('');
	return spans.some(({ text: _text, ...rest }) => isStyled(rest)) ? { text, spans } : { text };
}
