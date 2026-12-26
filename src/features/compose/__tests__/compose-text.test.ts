import { describe, expect, it } from 'vite-plus/test';

import { capitalized } from '../model/compose-field-options';
import {
	countLeading,
	swiftInt,
	validName,
	validVariableName,
	withoutTrailing
} from '../model/compose-text';
import { EnvDocument } from '../model/env-document';
import { ProjectDraftReview } from '../model/project-draft-snapshot';
import { parseSyntax, type SyntaxNode } from '../model/yaml-syntax';

const scalarType = (text: string) => {
	let node: SyntaxNode | undefined = parseSyntax(`k: ${text}`).root;
	while (node && node.type !== 'block_mapping_pair') node = node.namedChildren[0];
	return node?.childByFieldName('value')?.namedChildren[0]?.namedChildren[0]?.type;
};

describe('compose text helpers', () => {
	it('accepts only ASCII resource and variable names', () => {
		expect(['web', 'a.b_c-1', '1'].every(validName)).toBe(true);
		expect(['', 'a b', 'ünï', 'a/b', 'a\n'].some(validName)).toBe(false);
		expect(['A', '_x1'].every(validVariableName)).toBe(true);
		expect(['', '1A', 'a-b', 'Ä'].some(validVariableName)).toBe(false);
	});

	it('reads signed whole numbers', () => {
		expect(['12', '+3', '-1'].map(swiftInt)).toEqual([12, 3, -1]);
		expect(['', '+', '1.5', ' 1', '--1', '٣', '1\n'].map(swiftInt)).toEqual(
			Array.from({ length: 7 })
		);
	});

	it('counts leading and strips trailing characters', () => {
		expect(countLeading('  \tx ', ' ')).toBe(2);
		expect(countLeading('  ', ' ')).toBe(2);
		expect(countLeading('', ' ')).toBe(0);
		expect(withoutTrailing('\na \r\n\n', '\r\n')).toBe('\na ');
		expect(withoutTrailing('\n\n', '\n')).toBe('');
	});

	it('capitalizes each word and keeps the spacing', () => {
		expect(capitalized(' pull  POLICY\tx\n')).toBe(' Pull  Policy\tX\n');
	});
});

it('classifies plain scalars with the YAML core schema', () => {
	const types = {
		null_scalar: ['~', 'null', 'NULL'],
		boolean_scalar: ['true', 'False'],
		integer_scalar: ['12', '-3', '0o17', '0x1F'],
		float_scalar: ['1.', '.5', '-1e3', '-.inf', '.NaN'],
		string_scalar: ['nULL', 'yes', '1_000', '-.nan', '0b1', 'nginx']
	};
	for (const [type, samples] of Object.entries(types))
		expect(samples.map(scalarType)).toEqual(samples.map(() => type));
});

it('reports the YAML error message and location without repeating the position', () => {
	const issue = ProjectDraftReview.syntaxError('a: 1\nb: [\n');
	expect(issue?.location).toEqual({ line: 3, column: 1 });
	expect(issue?.message.startsWith('Invalid YAML at line 3, column 1: ')).toBe(true);
	expect(issue?.message.slice(34)).not.toContain('at line');
});

it('refuses to add a variable that any line already assigns', () => {
	for (const line of ['A=1', ' A = 1', 'export A=1', 'export\tA=1', 'B=1\rA=2'])
		expect(() => new EnvDocument(line).adding('A')).toThrow('That name already exists.');
	expect(new EnvDocument('export=1').adding('A')).toBe('export=1\nA=\n');
	expect(new EnvDocument('#A=1\r\nexportA=1\r\nB=A=1').adding('A')).toBe(
		'#A=1\r\nexportA=1\r\nB=A=1\r\nA=\r\n'
	);
});
