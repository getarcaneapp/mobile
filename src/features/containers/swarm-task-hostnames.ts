import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';

export const swarmTaskLabel = 'com.docker.swarm.task.id';
export const hostnameBatchSize = 100;

export type HostnameTarget = {
	environmentID: EnvironmentID;
	container: Pick<ContainerSummary, 'id' | 'labels'>;
};

export const hostnameKey = (environmentID: EnvironmentID, containerID: string) =>
	`${environmentID}/${containerID}`;

export function isSwarmTask(container: Pick<ContainerSummary, 'labels'>) {
	return (container.labels?.[swarmTaskLabel] ?? '') !== '';
}

export function hostnameBatches(
	targets: readonly HostnameTarget[],
	isKnown: (key: string) => boolean,
	isUnsupported: (environmentID: EnvironmentID) => boolean
): Map<EnvironmentID, string[][]> {
	const pending = new Map<EnvironmentID, string[]>();
	for (const { environmentID, container } of targets) {
		if (!isSwarmTask(container) || isUnsupported(environmentID)) continue;
		if (isKnown(hostnameKey(environmentID, container.id))) continue;
		const ids = pending.get(environmentID) ?? [];
		if (!ids.includes(container.id)) ids.push(container.id);
		pending.set(environmentID, ids);
	}
	const batches = new Map<EnvironmentID, string[][]>();
	for (const [environmentID, ids] of pending) {
		const chunks: string[][] = [];
		for (let start = 0; start < ids.length; start += hostnameBatchSize) {
			chunks.push(ids.slice(start, start + hostnameBatchSize));
		}
		batches.set(environmentID, chunks);
	}
	return batches;
}

function isUnsupportedError(error: unknown) {
	if (isArcaneError(error, 'notFound')) return true;
	return isArcaneError(error, 'unknown') && (error.statusCode === 404 || error.statusCode === 405);
}

export class SwarmTaskHostnameStore {
	private entries = new Map<string, string>();
	private inFlight = new Set<string>();
	private failed = new Set<string>();
	private unsupported = new Set<EnvironmentID>();
	private transport: object | undefined;
	private listeners = new Set<() => void>();

	subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	hostname = (environmentID: EnvironmentID, containerID: string): string | undefined => {
		const value = this.entries.get(hostnameKey(environmentID, containerID));
		return value === '' ? undefined : value;
	};

	private notify() {
		for (const listener of this.listeners) listener();
	}

	private reset(transport: object) {
		if (this.transport === transport) return;
		this.transport = transport;
		const hadEntries = this.entries.size > 0;
		this.entries = new Map();
		this.inFlight = new Set();
		this.failed = new Set();
		this.unsupported = new Set();
		if (hadEntries) this.notify();
	}

	async load(
		client: ArcaneClient,
		targets: readonly HostnameTarget[],
		retryFailures = false
	): Promise<void> {
		this.reset(client.transport);
		if (retryFailures) this.failed.clear();
		const transport = client.transport;
		const batches = hostnameBatches(
			targets,
			(key) => this.entries.has(key) || this.inFlight.has(key) || this.failed.has(key),
			(environmentID) => this.unsupported.has(environmentID)
		);
		await Promise.all(
			[...batches].map(async ([environmentID, chunks]) => {
				for (const ids of chunks) {
					if (this.transport !== transport || this.unsupported.has(environmentID)) return;
					const keys = ids.map((id) => hostnameKey(environmentID, id));
					for (const key of keys) this.inFlight.add(key);
					try {
						const result = await client.containers.swarmTaskHostnames({
							envID: environmentID,
							containerIDs: ids
						});
						if (this.transport !== transport) return;
						let changed = false;
						for (const id of ids) {
							const key = hostnameKey(environmentID, id);
							const hostname = result[id];
							if (hostname === undefined) {
								this.failed.add(key);
								continue;
							}
							if (this.entries.get(key) !== hostname) {
								this.entries.set(key, hostname);
								changed = true;
							}
						}
						if (changed) this.notify();
					} catch (error) {
						if (this.transport !== transport) return;
						if (isUnsupportedError(error)) this.unsupported.add(environmentID);
						else for (const key of keys) this.failed.add(key);
					} finally {
						for (const key of keys) this.inFlight.delete(key);
					}
				}
			})
		);
	}
}
