export function trimLeadingSlashes(path: string): string {
	let start = 0;
	while (path[start] === '/') start += 1;
	return path.slice(start);
}

export function trimTrailingSlashes(path: string): string {
	let end = path.length;
	while (path[end - 1] === '/') end -= 1;
	return path.slice(0, end);
}

export function trimSlashes(path: string): string {
	return trimTrailingSlashes(trimLeadingSlashes(path));
}
