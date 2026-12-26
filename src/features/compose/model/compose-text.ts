const digits = '0123456789';
const variableStart = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_';
const digitCharacters = new Set(digits);
const variableCharacters = new Set(variableStart + digits);
const nameCharacters = new Set(variableStart + digits + '.-');

const consistsOf = (value: string, characters: ReadonlySet<string>) =>
	value !== '' && Array.from(value).every((character) => characters.has(character));

export const validName = (value: string) => consistsOf(value, nameCharacters);

export const validVariableName = (value: string) =>
	consistsOf(value, variableCharacters) && !digitCharacters.has(value.charAt(0));

export function swiftInt(value: string): number | undefined {
	const unsigned = value.startsWith('+') || value.startsWith('-') ? value.slice(1) : value;
	return consistsOf(unsigned, digitCharacters) ? Number(value) : undefined;
}

export function countLeading(text: string, characters: string): number {
	let count = 0;
	while (count < text.length && characters.includes(text.charAt(count))) count += 1;
	return count;
}

export function withoutTrailing(text: string, characters: string): string {
	let end = text.length;
	while (end > 0 && characters.includes(text.charAt(end - 1))) end -= 1;
	return text.slice(0, end);
}
