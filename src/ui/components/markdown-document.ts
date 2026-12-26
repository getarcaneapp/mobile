export type MarkdownTableAlignment = 'leading' | 'center' | 'trailing';

export type MarkdownListItem = {
	text: string;
	depth: number;
	marker: string;
	checked?: boolean;
};

export type MarkdownBlock =
	| { kind: 'heading'; level: number; text: string }
	| { kind: 'paragraph'; text: string }
	| { kind: 'code'; language?: string; text: string }
	| { kind: 'quote'; blocks: MarkdownBlock[] }
	| { kind: 'list'; ordered: boolean; items: MarkdownListItem[] }
	| { kind: 'rule' }
	| {
			kind: 'table';
			header: string[];
			alignments: MarkdownTableAlignment[];
			rows: string[][];
	  };

export type MarkdownInlineRun = {
	text: string;
	bold?: boolean;
	italic?: boolean;
	strike?: boolean;
	code?: boolean;
	link?: string;
};

const fencePattern = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)?.*$/;
const closingFencePattern = /^ {0,3}(`{3,}|~{3,})\s*$/;
const headingPattern = /^ {0,3}(#{1,6})(?:\s+(.*?))?\s*#*\s*$/;
const rulePattern = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const listPattern = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const quotePattern = /^ {0,3}>\s?(.*)$/;
const setextPattern = /^ {0,3}(=+|-+)\s*$/;
const tableDelimiterPattern = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const taskPattern = /^\[([ xX])\]\s+(.*)$/;
const markdownExtensions = new Set(['md', 'markdown', 'mdown', 'mkd', 'mkdn']);

export function isMarkdownPath(path: string): boolean {
	const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
	const dot = name.lastIndexOf('.');
	return dot > 0 && markdownExtensions.has(name.slice(dot + 1));
}

function indentWidth(value: string): number {
	let width = 0;
	for (const character of value) {
		if (character === ' ') width += 1;
		else if (character === '\t') width += 4 - (width % 4);
		else break;
	}
	return width;
}

function isBlank(line: string): boolean {
	return line.trim() === '';
}

function splitTableRow(line: string): string[] {
	let trimmed = line.trim();
	if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
	if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);
	const cells: string[] = [];
	let current = '';
	let inCode = false;
	for (let index = 0; index < trimmed.length; index += 1) {
		const character = trimmed[index];
		if (character === '\\' && trimmed[index + 1] === '|') {
			current += '|';
			index += 1;
		} else if (character === '`') {
			inCode = !inCode;
			current += character;
		} else if (character === '|' && !inCode) {
			cells.push(current.trim());
			current = '';
		} else {
			current += character;
		}
	}
	cells.push(current.trim());
	return cells;
}

function tableAlignment(cell: string): MarkdownTableAlignment {
	const trimmed = cell.trim();
	const left = trimmed.startsWith(':');
	const right = trimmed.endsWith(':');
	if (left && right) return 'center';
	return right ? 'trailing' : 'leading';
}

function startsBlock(line: string, next: string | undefined): boolean {
	return (
		fencePattern.test(line) ||
		headingPattern.test(line) ||
		rulePattern.test(line) ||
		quotePattern.test(line) ||
		listPattern.test(line) ||
		(line.includes('|') && next !== undefined && tableDelimiterPattern.test(next))
	);
}

function joinParagraph(lines: string[]): string {
	return lines
		.map((line, index) => {
			const isLast = index === lines.length - 1;
			const hardBreak = !isLast && (/ {2,}$/.test(line) || line.endsWith('\\'));
			const content = line.trim().replace(/\\$/, '');
			return hardBreak ? `${content}\n` : isLast ? content : `${content} `;
		})
		.join('');
}

export function parseMarkdown(source: string): MarkdownBlock[] {
	const lines = source.replace(/\r\n?/g, '\n').split('\n');
	const blocks: MarkdownBlock[] = [];
	let index = 0;
	while (index < lines.length) {
		const line = lines[index] ?? '';
		if (isBlank(line)) {
			index += 1;
			continue;
		}

		const fence = fencePattern.exec(line);
		if (fence) {
			const marker = fence[1] ?? '```';
			const indent = indentWidth(line);
			const body: string[] = [];
			index += 1;
			while (index < lines.length) {
				const current = lines[index] ?? '';
				const closing = closingFencePattern.exec(current)?.[1];
				if (closing !== undefined && closing[0] === marker[0] && closing.length >= marker.length) {
					index += 1;
					break;
				}
				body.push(current.slice(Math.min(indent, indentWidth(current))));
				index += 1;
			}
			const language = fence[2]?.trim();
			blocks.push({
				kind: 'code',
				language: language ? language : undefined,
				text: body.join('\n')
			});
			continue;
		}

		const heading = headingPattern.exec(line);
		const hashes = heading?.[1];
		if (hashes !== undefined) {
			blocks.push({ kind: 'heading', level: hashes.length, text: heading?.[2]?.trim() ?? '' });
			index += 1;
			continue;
		}

		if (rulePattern.test(line)) {
			blocks.push({ kind: 'rule' });
			index += 1;
			continue;
		}

		if (quotePattern.test(line)) {
			const body: string[] = [];
			while (index < lines.length) {
				const current = lines[index] ?? '';
				const match = quotePattern.exec(current);
				if (match) body.push(match[1] ?? '');
				else if (!isBlank(current) && body.length > 0 && !isBlank(body[body.length - 1] ?? ''))
					body.push(current);
				else break;
				index += 1;
			}
			blocks.push({ kind: 'quote', blocks: parseMarkdown(body.join('\n')) });
			continue;
		}

		const next = lines[index + 1];
		if (line.includes('|') && next !== undefined && tableDelimiterPattern.test(next)) {
			const header = splitTableRow(line);
			const alignments = splitTableRow(next).map(tableAlignment);
			const rows: string[][] = [];
			index += 2;
			while (index < lines.length) {
				const current = lines[index] ?? '';
				if (isBlank(current) || !current.includes('|')) break;
				rows.push(splitTableRow(current));
				index += 1;
			}
			blocks.push({ kind: 'table', header, alignments, rows });
			continue;
		}

		const listMatch = listPattern.exec(line);
		if (listMatch) {
			const ordered = /\d/.test(listMatch[2] ?? '');
			const baseIndent = indentWidth(line);
			const items: MarkdownListItem[] = [];
			const indents: number[] = [];
			while (index < lines.length) {
				const current = lines[index] ?? '';
				const match = listPattern.exec(current);
				if (match) {
					const indent = indentWidth(current);
					if (indent < baseIndent) break;
					if (indent === baseIndent && /\d/.test(match[2] ?? '') !== ordered) break;
					while (indents.length > 0 && indent < (indents[indents.length - 1] ?? 0)) indents.pop();
					if (indents.length === 0 || indent > (indents[indents.length - 1] ?? 0))
						indents.push(indent);
					const task = taskPattern.exec(match[3] ?? '');
					items.push({
						text: (task ? task[2] : match[3])?.trim() ?? '',
						depth: indents.length - 1,
						marker: match[2] ?? '-',
						...(task ? { checked: task[1] !== ' ' } : {})
					});
					index += 1;
					continue;
				}
				if (isBlank(current)) {
					const following = lines[index + 1];
					if (
						following !== undefined &&
						listPattern.test(following) &&
						indentWidth(following) >= baseIndent
					) {
						index += 1;
						continue;
					}
					break;
				}
				const last = items[items.length - 1];
				if (
					last === undefined ||
					(indentWidth(current) === 0 && startsBlock(current, lines[index + 1]))
				)
					break;
				last.text = `${last.text} ${current.trim()}`;
				index += 1;
			}
			blocks.push({ kind: 'list', ordered, items });
			continue;
		}

		if (indentWidth(line) >= 4) {
			const body: string[] = [];
			while (index < lines.length) {
				const current = lines[index] ?? '';
				if (!isBlank(current) && indentWidth(current) < 4) break;
				body.push(current.replace(/^( {4}|\t)/, ''));
				index += 1;
			}
			while (body.length > 0 && isBlank(body[body.length - 1] ?? '')) body.pop();
			blocks.push({ kind: 'code', text: body.join('\n') });
			continue;
		}

		const paragraph: string[] = [line];
		index += 1;
		let setextLevel: number | undefined;
		while (index < lines.length) {
			const current = lines[index] ?? '';
			if (isBlank(current)) break;
			const setext = setextPattern.exec(current);
			if (setext) {
				setextLevel = setext[1]?.startsWith('=') ? 1 : 2;
				index += 1;
				break;
			}
			if (startsBlock(current, lines[index + 1])) break;
			paragraph.push(current);
			index += 1;
		}
		const text = joinParagraph(paragraph);
		if (setextLevel !== undefined) blocks.push({ kind: 'heading', level: setextLevel, text });
		else if (stripHTML(text).trim() !== '') blocks.push({ kind: 'paragraph', text });
	}
	return blocks;
}

function stripHTML(text: string): string {
	return text.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?[A-Za-z][^<>]*>|<!--[\s\S]*?-->/g, '');
}

const escapable = new Set('\\`*_{}[]()#+-.!|~<>'.split(''));

function findClosing(text: string, from: number, delimiter: string): number {
	let index = from;
	while (index < text.length) {
		const character = text[index];
		if (character === '\\') {
			index += 2;
			continue;
		}
		if (character === '`') {
			const run = /^`+/.exec(text.slice(index))?.[0] ?? '`';
			const end = text.indexOf(run, index + run.length);
			index = end < 0 ? index + run.length : end + run.length;
			continue;
		}
		if (text.startsWith(delimiter, index) && !/\s/.test(text[index - 1] ?? ' ')) {
			if (delimiter.length === 1 && text[index + 1] === delimiter) {
				index += 2;
				continue;
			}
			if (delimiter === '_' && /[A-Za-z0-9]/.test(text[index + 1] ?? '')) {
				index += 1;
				continue;
			}
			return index;
		}
		index += 1;
	}
	return -1;
}

function findBracketEnd(text: string, open: number): number {
	let depth = 0;
	for (let index = open; index < text.length; index += 1) {
		const character = text[index];
		if (character === '\\') index += 1;
		else if (character === '[') depth += 1;
		else if (character === ']') {
			depth -= 1;
			if (depth === 0) return index;
		}
	}
	return -1;
}

function parseLinkTarget(text: string, open: number): { url: string; end: number } | undefined {
	if (text[open] !== '(') return undefined;
	let depth = 0;
	for (let index = open; index < text.length; index += 1) {
		const character = text[index];
		if (character === '\\') index += 1;
		else if (character === '(') depth += 1;
		else if (character === ')') {
			depth -= 1;
			if (depth === 0) {
				const inner = text.slice(open + 1, index).trim();
				const url = inner.startsWith('<')
					? inner.slice(1, inner.indexOf('>') < 0 ? undefined : inner.indexOf('>'))
					: (inner.split(/\s+/)[0] ?? '');
				return { url, end: index + 1 };
			}
		}
	}
	return undefined;
}

type InlineStyle = Omit<MarkdownInlineRun, 'text'>;

function pushRun(runs: MarkdownInlineRun[], text: string, style: InlineStyle) {
	if (text === '') return;
	const last = runs[runs.length - 1];
	if (
		last !== undefined &&
		last.bold === style.bold &&
		last.italic === style.italic &&
		last.strike === style.strike &&
		last.code === style.code &&
		last.link === style.link
	) {
		last.text += text;
		return;
	}
	runs.push({ text, ...style });
}

function parseInto(text: string, style: InlineStyle, runs: MarkdownInlineRun[]) {
	let buffer = '';
	const flush = () => {
		pushRun(runs, buffer, style);
		buffer = '';
	};
	let index = 0;
	while (index < text.length) {
		const character = text[index] ?? '';
		const rest = text.slice(index);

		if (character === '\\' && escapable.has(text[index + 1] ?? '')) {
			buffer += text[index + 1];
			index += 2;
			continue;
		}

		if (character === '`') {
			const run = /^`+/.exec(rest)?.[0] ?? '`';
			const end = text.indexOf(run, index + run.length);
			if (end > 0) {
				flush();
				const content = text.slice(index + run.length, end);
				const trimmed =
					content.startsWith(' ') && content.endsWith(' ') && content.trim() !== ''
						? content.slice(1, -1)
						: content;
				pushRun(runs, trimmed, { ...style, code: true });
				index = end + run.length;
				continue;
			}
			buffer += run;
			index += run.length;
			continue;
		}

		if (character === '!' && text[index + 1] === '[') {
			const close = findBracketEnd(text, index + 1);
			const target = close < 0 ? undefined : parseLinkTarget(text, close + 1);
			if (target) {
				flush();
				parseInto(text.slice(index + 2, close), style, runs);
				index = target.end;
				continue;
			}
		}

		if (character === '[') {
			const close = findBracketEnd(text, index);
			const target = close < 0 ? undefined : parseLinkTarget(text, close + 1);
			if (target) {
				flush();
				parseInto(text.slice(index + 1, close), { ...style, link: target.url || style.link }, runs);
				index = target.end;
				continue;
			}
		}

		if (character === '<') {
			const autolink = /^<((?:https?|mailto):[^\s<>]+)>/i.exec(rest);
			if (autolink) {
				flush();
				pushRun(runs, autolink[1] ?? '', { ...style, link: autolink[1] });
				index += autolink[0].length;
				continue;
			}
			if (/^<br\s*\/?>/i.test(rest)) {
				buffer += '\n';
				index += /^<br\s*\/?>/i.exec(rest)?.[0].length ?? 1;
				continue;
			}
			const tag = /^(?:<\/?[A-Za-z][^<>]*>|<!--[\s\S]*?-->)/.exec(rest);
			if (tag) {
				index += tag[0].length;
				continue;
			}
		}

		const delimiter = rest.startsWith('~~')
			? '~~'
			: rest.startsWith('**') || rest.startsWith('__')
				? rest.slice(0, 2)
				: character === '*' || character === '_'
					? character
					: undefined;
		if (delimiter !== undefined) {
			const opensWord = !/\s/.test(text[index + delimiter.length] ?? ' ');
			const intraword = delimiter[0] === '_' && /[A-Za-z0-9]/.test(text[index - 1] ?? '');
			const close =
				opensWord && !intraword ? findClosing(text, index + delimiter.length, delimiter) : -1;
			if (close >= index + delimiter.length) {
				const inner = text.slice(index + delimiter.length, close);
				if (inner !== '') {
					flush();
					const nested: InlineStyle =
						delimiter === '~~'
							? { ...style, strike: true }
							: delimiter.length === 2
								? { ...style, bold: true }
								: { ...style, italic: true };
					parseInto(inner, nested, runs);
					index = close + delimiter.length;
					continue;
				}
			}
			buffer += delimiter;
			index += delimiter.length;
			continue;
		}

		buffer += character;
		index += 1;
	}
	flush();
}

export function parseInlineMarkdown(text: string): MarkdownInlineRun[] {
	const runs: MarkdownInlineRun[] = [];
	parseInto(text, {}, runs);
	return runs;
}

export function inlinePlainText(text: string): string {
	return parseInlineMarkdown(text)
		.map((run) => run.text)
		.join('');
}

function escapeMarkdown(text: string): string {
	return text.replace(/[\\`*_~[\]<>]/g, (character) => `\\${character}`);
}

function codeSpan(text: string): string {
	const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
	const fence = '`'.repeat(longest + 1);
	const padded = text.startsWith('`') || text.endsWith('`') ? ` ${text} ` : text;
	return `${fence}${padded}${fence}`;
}

function wrap(text: string, delimiter: string): string {
	const leading = /^\s*/.exec(text)?.[0] ?? '';
	const trailing = /\s*$/.exec(text)?.[0] ?? '';
	const core = text.slice(leading.length, text.length - trailing.length);
	return core === '' ? text : `${leading}${delimiter}${core}${delimiter}${trailing}`;
}

function linkDestination(url: string): string {
	return url.replace(/[\s()<>]/g, (character) => encodeURIComponent(character));
}

export function inlineMarkdownSource(text: string): string {
	return parseInlineMarkdown(text)
		.map((run) => {
			let value = run.code ? codeSpan(run.text) : escapeMarkdown(run.text);
			if (run.strike) value = wrap(value, '~~');
			if (run.italic) value = wrap(value, '*');
			if (run.bold) value = wrap(value, '**');
			if (run.link && /^(https?|mailto):/i.test(run.link))
				value = `[${value}](${linkDestination(run.link)})`;
			return value;
		})
		.join('');
}
