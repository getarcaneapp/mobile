import { consistsOf, isAsciiAlphanumeric, isLowercaseHexDigit, replaceRuns } from '@/core/text';

const digestLength = 64;

const isWordCharacter = (character: string) => isAsciiAlphanumeric(character) || character === '_';

const isDigest = (word: string) =>
	word.length === digestLength && consistsOf(word, isLowercaseHexDigit);

const shortenedDigests = (text: string) =>
	replaceRuns(text, isWordCharacter, (word) => (isDigest(word) ? `${word.slice(0, 12)}…` : word));

export const readableEventText = (value: string) =>
	value.length < digestLength
		? value
		: value
				.split(' ')
				.map((part) => (part.length < digestLength ? part : shortenedDigests(part)))
				.join(' ');

export const eventRedundantDescription = (event: { title: string; description?: string }) =>
	!event.description ||
	readableEventText(event.description).toLowerCase() ===
		readableEventText(event.title).toLowerCase();
