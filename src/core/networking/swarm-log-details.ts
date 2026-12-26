import { consistsOf } from '../text';

const detailPrefix = 'com.docker.swarm.';
const isKeyCharacter = (character: string) =>
	(character >= 'a' && character <= 'z') || character === '_' || character === '.';

function valueEnd(text: string, start: number): number {
	const ends = [',', ' ', '\t']
		.map((character) => text.indexOf(character, start))
		.filter((index) => index >= 0);
	return ends.length === 0 ? text.length : Math.min(...ends);
}

export function withoutSwarmLogDetails(text: string): string {
	let end = 0;
	while (text.startsWith(detailPrefix, end)) {
		const equals = text.indexOf('=', end);
		if (equals < 0 || !consistsOf(text.slice(end + detailPrefix.length, equals), isKeyCharacter))
			break;
		end = valueEnd(text, equals);
		if (text[end] === ',') end += 1;
	}
	const hasSeparator = end > 0 && (text[end] === ' ' || text[end] === '\t');
	return text.slice(hasSeparator ? end + 1 : end);
}
