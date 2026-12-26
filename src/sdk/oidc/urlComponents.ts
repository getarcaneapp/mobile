import { splitURL, type QueryItem } from '../client/url';

export interface CallbackURLComponents {
	scheme: string;
	user?: string;
	password?: string;
	host?: string;
	port?: number;
	path: string;
	queryItems?: QueryItem[];
	fragment?: string;
}

function percentDecode(value: string): string {
	return decodeURIComponent(value);
}

export function urlComponents(url: string): CallbackURLComponents | undefined {
	const parts = splitURL(url);
	if (!parts) return undefined;
	const { scheme, user, password, host, port, path, query, fragment } = parts;
	try {
		return {
			scheme,
			user: user === undefined ? undefined : percentDecode(user),
			password: password === undefined ? undefined : percentDecode(password),
			host: host === undefined ? undefined : percentDecode(host),
			port,
			path,
			queryItems:
				query === undefined
					? undefined
					: query === ''
						? []
						: query.split('&').map((pair) => {
								const equals = pair.indexOf('=');
								return equals < 0
									? { name: percentDecode(pair) }
									: {
											name: percentDecode(pair.slice(0, equals)),
											value: percentDecode(pair.slice(equals + 1))
										};
							}),
			fragment
		};
	} catch {
		return undefined;
	}
}
