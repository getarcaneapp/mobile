import type { MarkdownBlock } from './markdown-document';

export type MarkdownViewProps = {
	text: string;
};

export type MarkdownRow = { id: string; block: MarkdownBlock };

export function markdownRows(blocks: readonly MarkdownBlock[]): MarkdownRow[] {
	return blocks.map((block, index) => ({ id: `${index}:${block.kind}`, block }));
}

export function markdownListMarker(ordered: boolean, marker: string, depth: number): string {
	if (ordered) return marker;
	const bullets = ['•', '◦', '▪'];
	return bullets[depth % bullets.length] ?? '•';
}
