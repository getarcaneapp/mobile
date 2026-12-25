import { consistsOf, isAsciiAlphanumeric, trimEndCharacters } from './text';

export function lastPathComponent(path: string): string {
	const trimmed = trimEndCharacters(path, '/');
	if (trimmed === '') return path === '' ? '' : '/';
	return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

export function deletingLastPathComponent(path: string): string {
	const trimmed = trimEndCharacters(path, '/');
	const index = trimmed.lastIndexOf('/');
	if (index < 0) return '';
	if (index === 0) return '/';
	return trimmed.slice(0, index);
}

export function fileExtension(name: string): string {
	const dot = name.lastIndexOf('.');
	return dot >= 0 && consistsOf(name.slice(dot + 1), isAsciiAlphanumeric) ? name.slice(dot) : '';
}

export const routeGroupName = (segment: string | undefined) =>
	segment !== undefined && segment.length > 2 && segment.startsWith('(') && segment.endsWith(')')
		? segment.slice(1, -1)
		: undefined;
