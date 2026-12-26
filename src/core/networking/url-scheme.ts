import { consistsOf, isAsciiAlphanumeric, isAsciiLetter } from '../text';

const isSchemeCharacter = (character: string) =>
	isAsciiAlphanumeric(character) || '+.-'.includes(character);

export function urlScheme(value: string): string | undefined {
	const scheme = value.slice(0, Math.max(value.indexOf(':'), 0));
	return isAsciiLetter(scheme.charAt(0)) && consistsOf(scheme, isSchemeCharacter)
		? scheme.toLowerCase()
		: undefined;
}

export function urlAuthority(value: string): string | undefined {
	const scheme = urlScheme(value);
	if (scheme === undefined || !value.startsWith('://', scheme.length)) return undefined;
	const rest = value.slice(scheme.length + 3);
	let end = 0;
	while (end < rest.length && !'/?#'.includes(rest.charAt(end))) end += 1;
	return rest.slice(0, end);
}
