const caches: Map<string, unknown>[] = [];

export function clearNavigationCaches() {
	for (const cache of caches) cache.clear();
}

export function navigationCache<T>() {
	const entries = new Map<string, T>();
	caches.push(entries);
	return {
		get: (key: string) => entries.get(key),
		delete: (key: string) => entries.delete(key),
		set(key: string, value: T) {
			entries.delete(key);
			entries.set(key, value);
			if (entries.size > 32) {
				const oldest = entries.keys().next().value;
				if (oldest !== undefined) entries.delete(oldest);
			}
		}
	};
}
