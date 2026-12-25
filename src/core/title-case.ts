import { isLetterOrNumber, isWhitespace, splitWhere } from './text';

const isTitleSeparator = (character: string) =>
	isWhitespace(character) || '_.-'.includes(character);

export function titleCasedWords(value: string): string {
	return splitWhere(value, isTitleSeparator)
		.map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1).toLocaleLowerCase())
		.join(' ');
}

export function capitalizedWords(
	value: string,
	isSeparator: (character: string) => boolean = isWhitespace
): string {
	let result = '';
	let startsWord = true;
	for (const character of value.toLowerCase()) {
		result += startsWord ? character.toUpperCase() : character;
		startsWord = isSeparator(character);
	}
	return result;
}

export const capitalizedParts = (value: string) =>
	capitalizedWords(value, (character) => character !== "'" && !isLetterOrNumber(character));
