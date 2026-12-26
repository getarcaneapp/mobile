type CharacterTest = (character: string) => boolean;

const firstNonAscii = '\u0080';
const letterOrNumber = /^[\p{L}\p{N}]$/u;
const lineBreaks = '\n\r\v\f\u0085\u2028\u2029';

export const isDigit = (character: string) => character >= '0' && character <= '9';

export const isAsciiLetter = (character: string) =>
	(character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z');

export const isAsciiAlphanumeric = (character: string) =>
	isAsciiLetter(character) || isDigit(character);

export const isHexDigit = (character: string) => '0123456789abcdefABCDEF'.includes(character);

export const isLowercaseHexDigit = (character: string) => '0123456789abcdef'.includes(character);

export const isWhitespace = (character: string) =>
	(character <= ' ' || character >= firstNonAscii) && character.trim() === '';

export const isLineBreak = (character: string) => lineBreaks.includes(character);

export const isLetterOrNumber = (character: string) =>
	character < firstNonAscii ? isAsciiAlphanumeric(character) : letterOrNumber.test(character);

export function consistsOf(value: string, test: CharacterTest): boolean {
	for (const character of value) if (!test(character)) return false;
	return value !== '';
}

export const isDigits = (value: string) => consistsOf(value, isDigit);

export const isWholeNumber = (value: string) =>
	isDigits(value.startsWith('+') || value.startsWith('-') ? value.slice(1) : value);

export const parseWholeNumber = (value: string) =>
	isWholeNumber(value) ? Number(value) : undefined;

export const isResourceName = (value: string) =>
	isAsciiAlphanumeric(value.charAt(0)) &&
	consistsOf(value, (character) => isAsciiAlphanumeric(character) || '_.-'.includes(character));

export const withoutPrefix = (value: string, prefix: string) =>
	value.startsWith(prefix) ? value.slice(prefix.length) : value;

export function trimStartCharacters(value: string, characters: string): string {
	let start = 0;
	while (start < value.length && characters.includes(value.charAt(start))) start += 1;
	return value.slice(start);
}

export function trimEndCharacters(value: string, characters: string): string {
	let end = value.length;
	while (end > 0 && characters.includes(value.charAt(end - 1))) end -= 1;
	return value.slice(0, end);
}

export const trimCharacters = (value: string, characters: string) =>
	trimEndCharacters(trimStartCharacters(value, characters), characters);

export const trimSlashes = (value: string) => trimCharacters(value, '/');

export function splitWhere(value: string, isSeparator: CharacterTest): string[] {
	const parts: string[] = [];
	let current = '';
	for (const character of value) {
		if (!isSeparator(character)) current += character;
		else if (current !== '') {
			parts.push(current);
			current = '';
		}
	}
	if (current !== '') parts.push(current);
	return parts;
}

export const nonEmptyLines = (value: string) =>
	splitWhere(value, (character) => character === '\n' || character === '\r');

export function replaceRuns(
	value: string,
	test: CharacterTest,
	replacement: (run: string) => string
): string {
	let result = '';
	let run = '';
	for (const character of value) {
		if (test(character)) {
			run += character;
			continue;
		}
		if (run !== '') result += replacement(run);
		run = '';
		result += character;
	}
	return run === '' ? result : result + replacement(run);
}
