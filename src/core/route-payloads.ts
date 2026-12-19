import { useEffect, useState } from 'react';
import { navigationCache } from './navigation-cache';

export function createRoutePayloads<Value = unknown>(prefix: string) {
	const payloads = navigationCache<Value>();
	let nextToken = 0;
	function get<T = Value>(token: string | undefined): T | undefined {
		return token ? (payloads.get(token) as T | undefined) : undefined;
	}
	function remove(token: string | undefined) {
		if (token) payloads.delete(token);
	}
	return {
		put(value: Value) {
			const token = `${prefix}${Date.now().toString(36)}${nextToken++}`;
			payloads.set(token, value);
			return token;
		},
		get,
		delete: remove,
		usePayload<T = Value>(token: string | undefined) {
			const [payload] = useState(() => get<T>(token));
			useEffect(() => () => remove(token), [token]);
			return payload;
		}
	};
}
