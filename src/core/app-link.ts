const linkPrefixes = ['arcane-mobile:///', 'arcane-mobile://', '/'];

export type AppLink = { action: string; query: Map<string, string> };

function decoded(value: string): string | undefined {
	try {
		return decodeURIComponent(value.replaceAll('+', ' '));
	} catch {
		return undefined;
	}
}

function queryParams(query: string): Map<string, string> {
	const params = new Map<string, string>();
	for (const pair of query.split('&')) {
		if (pair === '') continue;
		const equals = pair.indexOf('=');
		const name = decoded(equals < 0 ? pair : pair.slice(0, equals));
		const value = decoded(equals < 0 ? '' : pair.slice(equals + 1));
		if (name !== undefined && value !== undefined && !params.has(name)) params.set(name, value);
	}
	return params;
}

export function parseAppLink(link: string): AppLink | undefined {
	const lower = link.toLowerCase();
	const prefix = linkPrefixes.find((candidate) => lower.startsWith(candidate));
	if (prefix === undefined) return undefined;
	const [target = ''] = link.slice(prefix.length).split('#', 1);
	const question = target.indexOf('?');
	const route = question < 0 ? target : target.slice(0, question);
	return {
		action: (route.endsWith('/') ? route.slice(0, -1) : route).toLowerCase(),
		query: queryParams(question < 0 ? '' : target.slice(question + 1))
	};
}

export function isAuthCallbackLink(link: string): boolean {
	const lower = link.toLowerCase();
	const prefix = linkPrefixes.find((candidate) => lower.startsWith(candidate));
	if (prefix === undefined || prefix === '/') return false;
	const route = lower.slice(prefix.length);
	return ['oidc-callback', 'passkey-callback'].some(
		(callback) =>
			route === callback ||
			['/', '?', '#'].some((delimiter) => route.startsWith(callback + delimiter))
	);
}
