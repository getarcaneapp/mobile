export type PortBinding = {
	ip?: string;
	hostPort?: number;
	containerPort: number;
	protocol: string;
};

export type MergedBinding<T> = { key: string; items: [T, ...T[]] };

const dualStackScopes = new Map([
	['0.0.0.0', 'any'],
	['::', 'any'],
	['127.0.0.1', 'loopback'],
	['::1', 'loopback']
]);

const isIPv6 = (ip: string) => ip.includes(':');

export function displayHostIP(value: string | undefined): string {
	const trimmed = (value ?? '').trim().replace(/^\[(.*)\]$/, '$1');
	if (trimmed === '' || trimmed.toLowerCase() === 'invalid ip') return '0.0.0.0';
	return trimmed;
}

export function hostAddress(ip: string | undefined, port: number | undefined): string {
	const host = displayHostIP(ip);
	if (port === undefined) return host;
	return `${isIPv6(host) ? `[${host}]` : host}:${port}`;
}

export function hasDualStackCounterpart(binding: Pick<PortBinding, 'ip' | 'hostPort'>): boolean {
	return (binding.hostPort ?? 0) > 0 && dualStackScopes.has(displayHostIP(binding.ip));
}

export function portBindingKey(binding: PortBinding): string {
	const ip = displayHostIP(binding.ip);
	const address = hasDualStackCounterpart(binding) ? dualStackScopes.get(ip) : ip;
	return [
		address,
		binding.hostPort ?? 0,
		binding.containerPort,
		binding.protocol.toLowerCase()
	].join(':');
}

export function mergePortBindings<T>(
	items: readonly T[],
	bindingOf: (item: T) => PortBinding,
	scopeOf: (item: T) => string = () => ''
): MergedBinding<T>[] {
	const merged = new Map<string, MergedBinding<T>>();
	for (const item of items) {
		const binding = bindingOf(item);
		const scope = scopeOf(item);
		const key = `${scope === '' ? '' : `${scope}:`}${portBindingKey(binding)}`;
		const existing = merged.get(key);
		if (!existing) merged.set(key, { key, items: [item] });
		else if (isIPv6(displayHostIP(binding.ip))) existing.items.push(item);
		else existing.items.unshift(item);
	}
	return [...merged.values()];
}

export const distinctPortLabels = (labels: readonly string[]): string[] => [...new Set(labels)];
