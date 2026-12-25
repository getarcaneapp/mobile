import { containsOnly, DIGITS, isDigits, LETTERS } from './characters';
import { trimSlashes, trimTrailingSlashes } from './slashes';

export interface QueryItem {
	name: string;
	value?: string;
}

export function q(name: string, value: string | number | boolean | undefined): QueryItem {
	return value === undefined ? { name } : { name, value: String(value) };
}

export function boolString(value: boolean): string {
	return value ? 'true' : 'false';
}

function encodeExcept(value: string, kept: string): string {
	let encoded = encodeURIComponent(value);
	if (!encoded.includes('%')) return encoded;
	for (const character of kept) {
		encoded = encoded.replaceAll(encodeURIComponent(character), character);
	}
	return encoded;
}

export function encodePathSegment(segment: string): string {
	return encodeExcept(segment, ':@$&+,;=');
}

function endBeforeAny(value: string, stops: string): number {
	let end = value.length;
	for (const stop of stops) {
		const index = value.indexOf(stop);
		if (index >= 0 && index < end) end = index;
	}
	return end;
}

export function withoutQuery(url: string): string {
	return url.slice(0, endBeforeAny(url, '?#'));
}

export function lastPathComponent(uri: string): string {
	const path = trimTrailingSlashes(withoutQuery(uri));
	const component = path.slice(path.lastIndexOf('/') + 1);
	try {
		return decodeURIComponent(component);
	} catch {
		return component;
	}
}

export interface URLParts {
	scheme: string;
	user?: string;
	password?: string;
	host?: string;
	port?: number;
	path: string;
	query?: string;
	fragment?: string;
}

const SCHEME_CHARACTERS = `${LETTERS}${DIGITS}+.-`;
const LINE_BREAKS = ['\n', '\r', '\u2028', '\u2029'];

function splitAuthority(rest: string): Omit<URLParts, 'scheme'> {
	const at = rest.slice(0, endBeforeAny(rest, '/?#')).indexOf('@');
	const userInfo = at >= 0 ? rest.slice(0, at) : undefined;
	const colon = userInfo?.indexOf(':') ?? -1;
	const afterUser = rest.slice(at + 1);
	const bracket = afterUser.startsWith('[') ? afterUser.indexOf(']') : -1;
	const hostEnd = bracket >= 0 ? bracket + 1 : endBeforeAny(afterUser, ':/?#');
	const hasPort = afterUser[hostEnd] === ':';
	const portStart = hasPort ? hostEnd + 1 : hostEnd;
	let portEnd = portStart;
	while (hasPort && isDigits(afterUser.charAt(portEnd))) portEnd += 1;
	return {
		user: colon >= 0 ? userInfo?.slice(0, colon) : userInfo,
		password: colon >= 0 ? userInfo?.slice(colon + 1) : undefined,
		host: afterUser.slice(0, hostEnd),
		port: portEnd > portStart ? Number(afterUser.slice(portStart, portEnd)) : undefined,
		path: afterUser.slice(portEnd)
	};
}

export function splitURL(url: string): URLParts | undefined {
	const colon = url.indexOf(':');
	const scheme = url.slice(0, Math.max(colon, 0));
	if (!scheme || !LETTERS.includes(scheme.charAt(0))) return undefined;
	if (!containsOnly(scheme, SCHEME_CHARACTERS)) return undefined;
	const rest = url.slice(colon + 1);
	const parts = rest.startsWith('//') ? splitAuthority(rest.slice(2)) : { path: rest };
	const hash = parts.path.indexOf('#');
	const fragment = hash >= 0 ? parts.path.slice(hash + 1) : undefined;
	if (LINE_BREAKS.some((lineBreak) => fragment?.includes(lineBreak))) return undefined;
	const beforeHash = hash >= 0 ? parts.path.slice(0, hash) : parts.path;
	const question = beforeHash.indexOf('?');
	return {
		...parts,
		scheme,
		path: question >= 0 ? beforeHash.slice(0, question) : beforeHash,
		query: question >= 0 ? beforeHash.slice(question + 1) : undefined,
		fragment
	};
}

export interface ParsedURL extends URLParts {
	host: string;
}

export function parseURL(url: string): ParsedURL | undefined {
	const parts = splitURL(url.trim());
	if (parts?.host === undefined) return undefined;
	return {
		...parts,
		scheme: parts.scheme.toLowerCase(),
		host: parts.host,
		path: parts.path || '/'
	};
}

export function appendingAPIPath(baseURL: string, path: string): string {
	const base = withoutQuery(baseURL);
	const normalizedBase = base.endsWith('/') ? base : `${base}/`;
	const trimmed = trimSlashes(path).split('/').map(encodePathSegment).join('/');
	const parsed = parseURL(normalizedBase);
	const basePath = parsed?.path ?? '/';
	const query = baseQuery(baseURL);
	const suffix = query ? `?${query}` : '';
	if (basePath.endsWith('/api/')) return `${normalizedBase}${trimmed}${suffix}`;
	return `${normalizedBase}api/${trimmed}${suffix}`;
}

export function baseQuery(url: string): string | undefined {
	const hashIndex = url.indexOf('#');
	const withoutHash = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
	const queryIndex = withoutHash.indexOf('?');
	if (queryIndex < 0) return undefined;
	const query = withoutHash
		.slice(queryIndex + 1)
		.split('&')
		.filter((part) => part !== '')
		.join('&');
	return query === '' ? undefined : query;
}

export function withQueryItems(url: string, items: readonly QueryItem[]): string {
	if (items.length === 0) return url;
	const encode = (value: string) => encodeExcept(value, ':/@,$;?');
	const hashIndex = url.indexOf('#');
	const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
	const hash = hashIndex >= 0 ? url.slice(hashIndex) : '';
	const query = items
		.map((item) =>
			item.value === undefined ? encode(item.name) : `${encode(item.name)}=${encode(item.value)}`
		)
		.join('&');
	const separator = base.includes('?')
		? base.endsWith('?') || base.endsWith('&')
			? ''
			: '&'
		: '?';
	return `${base}${separator}${query}${hash}`;
}

export function webSocketURL(url: string): string {
	if (url.startsWith('https:')) return `wss:${url.slice('https:'.length)}`;
	if (url.startsWith('http:')) return `ws:${url.slice('http:'.length)}`;
	return url;
}
