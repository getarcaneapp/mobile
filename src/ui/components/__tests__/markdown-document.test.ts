import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	inlineMarkdownSource,
	inlinePlainText,
	isMarkdownPath,
	parseInlineMarkdown,
	parseMarkdown
} from '../markdown-document';

describe('isMarkdownPath', () => {
	it('matches markdown extensions only', () => {
		assert.equal(isMarkdownPath('README.md'), true);
		assert.equal(isMarkdownPath('docs/Guide.MARKDOWN'), true);
		assert.equal(isMarkdownPath('compose.yaml'), false);
		assert.equal(isMarkdownPath('.md'), false);
		assert.equal(isMarkdownPath('notes.md.bak'), false);
	});
});

describe('parseMarkdown', () => {
	it('parses headings, paragraphs and rules', () => {
		assert.deepEqual(parseMarkdown('# Title\n\nFirst line\nsecond line\n\n---\nTitle 2\n==='), [
			{ kind: 'heading', level: 1, text: 'Title' },
			{ kind: 'paragraph', text: 'First line second line' },
			{ kind: 'rule' },
			{ kind: 'heading', level: 1, text: 'Title 2' }
		]);
	});

	it('keeps hard line breaks', () => {
		assert.deepEqual(parseMarkdown('one  \ntwo\\\nthree'), [
			{ kind: 'paragraph', text: 'one\ntwo\nthree' }
		]);
	});

	it('parses fenced and indented code verbatim', () => {
		assert.deepEqual(parseMarkdown('```yaml\nservices:\n  web: {}\n\n# not a heading\n```\n'), [
			{ kind: 'code', language: 'yaml', text: 'services:\n  web: {}\n\n# not a heading' }
		]);
		assert.deepEqual(parseMarkdown('Intro\n\n    docker compose up\n    exit'), [
			{ kind: 'paragraph', text: 'Intro' },
			{ kind: 'code', text: 'docker compose up\nexit' }
		]);
		assert.deepEqual(parseMarkdown('~~~\nunterminated'), [
			{ kind: 'code', language: undefined, text: 'unterminated' }
		]);
	});

	it('parses nested, ordered and task lists', () => {
		assert.deepEqual(parseMarkdown('- one\n  - nested\n    continued\n- [x] done\n- [ ] todo'), [
			{
				kind: 'list',
				ordered: false,
				items: [
					{ text: 'one', depth: 0, marker: '-' },
					{ text: 'nested continued', depth: 1, marker: '-' },
					{ text: 'done', depth: 0, marker: '-', checked: true },
					{ text: 'todo', depth: 0, marker: '-', checked: false }
				]
			}
		]);
		const [list] = parseMarkdown('1. first\n2. second\n\n3. third');
		assert.ok(list?.kind === 'list');
		assert.equal(list.ordered, true);
		assert.deepEqual(
			list.items.map((item) => item.marker),
			['1.', '2.', '3.']
		);
	});

	it('parses block quotes recursively', () => {
		assert.deepEqual(parseMarkdown('> **Note**\n> - a\n\nAfter'), [
			{
				kind: 'quote',
				blocks: [
					{ kind: 'paragraph', text: '**Note**' },
					{ kind: 'list', ordered: false, items: [{ text: 'a', depth: 0, marker: '-' }] }
				]
			},
			{ kind: 'paragraph', text: 'After' }
		]);
	});

	it('parses tables with alignment and escaped pipes', () => {
		assert.deepEqual(parseMarkdown('| Name | Value |\n|:--|--:|\n| a \\| b | `x|y` |\n'), [
			{
				kind: 'table',
				header: ['Name', 'Value'],
				alignments: ['leading', 'trailing'],
				rows: [['a | b', '`x|y`']]
			}
		]);
	});

	it('drops paragraphs that only contain HTML', () => {
		assert.deepEqual(parseMarkdown('<p align="center">\n<img src="logo.png">\n</p>\n\nText'), [
			{ kind: 'paragraph', text: 'Text' }
		]);
	});
});

describe('parseInlineMarkdown', () => {
	it('parses emphasis, code and links', () => {
		assert.deepEqual(
			parseInlineMarkdown('**bold** and *it* with `a*b` see [docs](https://e.x/a) ~~old~~'),
			[
				{ text: 'bold', bold: true },
				{ text: ' and ' },
				{ text: 'it', italic: true },
				{ text: ' with ' },
				{ text: 'a*b', code: true },
				{ text: ' see ' },
				{ text: 'docs', link: 'https://e.x/a' },
				{ text: ' ' },
				{ text: 'old', strike: true }
			]
		);
	});

	it('leaves snake_case, lone markers and escapes as text', () => {
		assert.equal(inlinePlainText('my_var_name 2 * 3 \\*not\\*'), 'my_var_name 2 * 3 *not*');
		assert.equal(inlinePlainText('price is 5*'), 'price is 5*');
	});

	it('turns images into alt text, autolinks into links and strips tags', () => {
		assert.deepEqual(parseInlineMarkdown('![Logo](logo.png) <https://a.b> <b>x</b><br>y'), [
			{ text: 'Logo ' },
			{ text: 'https://a.b', link: 'https://a.b' },
			{ text: ' x\ny' }
		]);
	});

	it('nests bold inside links', () => {
		assert.deepEqual(parseInlineMarkdown('[**A** b](https://x.y)'), [
			{ text: 'A', bold: true, link: 'https://x.y' },
			{ text: ' b', link: 'https://x.y' }
		]);
	});
});

describe('inlineMarkdownSource', () => {
	it('normalizes inline markdown for SwiftUI', () => {
		assert.equal(
			inlineMarkdownSource('** Bold** **Bold** <b>x</b> ![a](i.png) [site](https://e.x/a b) `c`'),
			'\\*\\* Bold\\*\\* **Bold** x a [site](https://e.x/a) `c`'
		);
		assert.equal(inlineMarkdownSource('[local](./docs.md) a_b'), 'local a\\_b');
		assert.equal(inlineMarkdownSource('`` a`b ``'), '``a`b``');
	});
});
