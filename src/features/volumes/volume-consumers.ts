import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';

export function resolveVolumeConsumers(ids: string[], containers: ContainerSummary[]) {
	let length = Infinity;
	for (const id of ids) length = Math.min(length, id.length);
	for (const container of containers) length = Math.min(length, container.id.length);
	const byPrefix = new Map<string, string[]>();
	for (const id of ids) {
		const prefix = id.slice(0, length);
		const group = byPrefix.get(prefix);
		if (group) group.push(id);
		else byPrefix.set(prefix, [id]);
	}
	const matches = new Map<string, ContainerSummary>();
	for (const container of containers) {
		const candidates = byPrefix.get(container.id.slice(0, length));
		if (!candidates) continue;
		for (const id of candidates) {
			if (
				id === container.id ||
				(!matches.has(id) && (container.id.startsWith(id) || id.startsWith(container.id)))
			)
				matches.set(id, container);
		}
	}
	return matches;
}
