import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { D } from '@/sdk/models/base/decoding';
import { SearchPaginationSort } from '@/sdk/models/base/pagination';
import { ContainerResourceSample } from '@/sdk/models/container/ContainerSummary';

type SampleRow = { id: string; resourceSample: ContainerResourceSample | undefined };
type SampleResponse = { rows: SampleRow[]; resourceSortSupported: boolean };

export function decodeResourceSamples(raw: unknown): SampleResponse {
	const o = D.object(raw, 'ContainerListResponse');
	const rows: SampleRow[] = [];
	if (Array.isArray(o.data)) {
		for (const item of o.data) {
			if (typeof item !== 'object' || item === null) continue;
			const row = item as Record<string, unknown>;
			if (typeof row.id !== 'string') continue;
			rows.push({
				id: row.id,
				resourceSample: D.attempt(() =>
					D.optNested(row, 'resourceSample', ContainerResourceSample.decode)
				)
			});
		}
	}
	return { rows, resourceSortSupported: D.optBoolean(o, 'resourceSortSupported') ?? false };
}

async function fetchResourceSamples(
	client: ArcaneClient,
	environmentID: EnvironmentID
): Promise<SampleResponse> {
	const text = await client.rest.transport.rawRequest(
		client.rest.environmentPath(environmentID, 'containers'),
		{
			query: [
				...SearchPaginationSort.queryItems({ limit: -1, sortBy: 'cpuUsage', sortOrder: 'desc' }),
				{ name: 'includeHidden', value: 'true' }
			]
		}
	);
	return client.rest.transport.decode(text, decodeResourceSamples);
}

type Samples = ReadonlyMap<string, ReadonlyMap<string, ContainerResourceSample>>;

function sameSample(a: ContainerResourceSample, b: ContainerResourceSample) {
	return (
		a === b ||
		(a.cpuPercent === b.cpuPercent &&
			a.memoryUsageBytes === b.memoryUsageBytes &&
			a.memoryLimitBytes === b.memoryLimitBytes &&
			a.sampleTime === b.sampleTime)
	);
}

function sameSamples(
	a: ReadonlyMap<string, ContainerResourceSample> | undefined,
	b: ReadonlyMap<string, ContainerResourceSample>
) {
	if (!a || a.size !== b.size) return false;
	for (const [id, sample] of b) {
		const other = a.get(id);
		if (!other || !sameSample(other, sample)) return false;
	}
	return true;
}

export class ContainerResourceSampleStore {
	static readonly refreshIntervalMs = 5_000;

	private samples: Samples = new Map();
	private unsupported = new Set<EnvironmentID>();
	private transport: object | undefined;
	revision = 0;
	private listeners = new Set<() => void>();

	subscribe = (listener: () => void) => {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	};

	getRevision = () => this.revision;

	private changed() {
		this.revision += 1;
		for (const listener of this.listeners) listener();
	}

	sample(containerID: string, environmentID: EnvironmentID): ContainerResourceSample | undefined {
		return this.samples.get(environmentID)?.get(containerID);
	}

	supports(environmentID: EnvironmentID): boolean {
		return !this.unsupported.has(environmentID);
	}

	isPending(environmentID: EnvironmentID): boolean {
		return !this.samples.has(environmentID) && !this.unsupported.has(environmentID);
	}

	async refresh(client: ArcaneClient, environments: readonly EnvironmentID[]): Promise<void> {
		const transport = client.transport;
		if (this.transport !== transport) {
			const hadData = this.samples.size > 0 || this.unsupported.size > 0;
			this.transport = transport;
			this.samples = new Map();
			this.unsupported = new Set();
			if (hadData) this.changed();
		}
		const targets = environments.filter((id) => !this.unsupported.has(id));
		if (targets.length === 0) return;
		const results = await Promise.all(
			targets.map(async (environmentID): Promise<[EnvironmentID, SampleResponse | undefined]> => {
				try {
					return [environmentID, await fetchResourceSamples(client, environmentID)];
				} catch {
					return [environmentID, undefined];
				}
			})
		);
		if (this.transport !== transport) return;
		let didChange = false;
		const next = new Map(this.samples);
		for (const [environmentID, response] of results) {
			if (!response) continue;
			if (!response.resourceSortSupported) {
				this.unsupported.add(environmentID);
				next.delete(environmentID);
				didChange = true;
				continue;
			}
			const previous = next.get(environmentID);
			const byID = new Map<string, ContainerResourceSample>();
			for (const container of response.rows) {
				const sample = container.resourceSample;
				if (!sample) continue;
				const kept = previous?.get(container.id);
				byID.set(container.id, kept && sameSample(kept, sample) ? kept : sample);
			}
			if (!sameSamples(next.get(environmentID), byID)) {
				next.set(environmentID, byID);
				didChange = true;
			}
		}
		if (didChange) {
			this.samples = next;
			this.changed();
		}
	}
}
