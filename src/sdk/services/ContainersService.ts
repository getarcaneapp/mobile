import type { ArcaneAuthorizedRequest } from '../client/ArcaneTransport';
import type { EnvironmentID } from '../client/environment';
import { boolString, q, type QueryItem } from '../client/url';
import type { RESTService } from '../http/RESTService';
import type { ContainerCreate } from '../models/container/ContainerCreate';
import { ContainerDetails, ContainerListResponse } from '../models/container/ContainerDetails';
import type {
	ContainerCommitRequest,
	ContainerCommitResult,
	ContainerEdit,
	ContainerEditConfig,
	ContainerGenerateComposeRequest,
	ContainerGenerateComposeResponse
} from '../models/container/ContainerEditing';
import { ContainerStatsPayload } from '../models/container/ContainerStats';
import type { ContainerCreated, ContainerStatusCounts } from '../models/container/ContainerSummary';
import { D } from '../models/base/decoding';
import { MessageResponse } from '../models/base/message';
import { SearchPaginationSort } from '../models/base/pagination';
import { LogStream, StatsStream } from '../streaming/Streams';
import { TerminalSession, type TerminalSize } from '../streaming/TerminalSession';

function decodeHostnames(raw: unknown): Record<string, string> {
	const result: Record<string, string> = {};
	if (!D.isRecord(raw)) return result;
	for (const [id, value] of Object.entries(raw)) {
		if (typeof value === 'string') result[id] = value;
	}
	return result;
}

export class ContainersService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	async list(
		args: {
			envID?: EnvironmentID;
			query?: SearchPaginationSort;
			groupBy?: string;
			includeInternal?: boolean;
			includeHidden?: boolean;
			updates?: string;
			standalone?: string;
			label?: string;
			status?: string;
		} = {}
	): Promise<ContainerListResponse> {
		const items = SearchPaginationSort.queryItems(args.query ?? {});
		if (args.groupBy !== undefined) items.push(q('groupBy', args.groupBy));
		if (args.includeInternal !== undefined)
			items.push(q('includeInternal', boolString(args.includeInternal)));
		if (args.includeHidden !== undefined)
			items.push(q('includeHidden', boolString(args.includeHidden)));
		if (args.updates !== undefined) items.push(q('updates', args.updates));
		if (args.standalone !== undefined) items.push(q('standalone', args.standalone));
		if (args.label !== undefined) items.push(q('label', args.label));
		if (args.status !== undefined) items.push(q('status', args.status));
		const text = await this.rest.transport.rawRequest(
			this.rest.environmentPath(args.envID, 'containers'),
			{
				query: items
			}
		);
		return this.rest.transport.decode(text, ContainerListResponse.decode);
	}

	statusCounts(
		args: { envID?: EnvironmentID; includeInternal?: boolean; includeHidden?: boolean } = {}
	): Promise<ContainerStatusCounts> {
		const items: QueryItem[] = [];
		if (args.includeInternal !== undefined)
			items.push(q('includeInternal', boolString(args.includeInternal)));
		if (args.includeHidden !== undefined)
			items.push(q('includeHidden', boolString(args.includeHidden)));
		return this.rest.get(this.rest.environmentPath(args.envID, 'containers/counts'), {
			query: items
		});
	}

	swarmTaskHostnames(args: {
		envID?: EnvironmentID;
		containerIDs: string[];
	}): Promise<Record<string, string>> {
		return this.rest.post(
			this.rest.environmentPath(args.envID, 'containers/swarm-tasks/hostnames'),
			{ body: { containerIds: args.containerIDs }, decode: decodeHostnames }
		);
	}

	inspect(args: { envID?: EnvironmentID; id: string }): Promise<ContainerDetails> {
		return this.rest.get(this.rest.environmentPath(args.envID, `containers/${args.id}`), {
			decode: ContainerDetails.decode
		});
	}

	create(args: { envID?: EnvironmentID; body: ContainerCreate }): Promise<ContainerCreated> {
		return this.rest.post(this.rest.environmentPath(args.envID, 'containers'), { body: args.body });
	}

	editConfig(args: { envID?: EnvironmentID; id: string }): Promise<ContainerEditConfig> {
		return this.rest.get(
			this.rest.environmentPath(args.envID, `containers/${args.id}/edit-config`)
		);
	}

	edit(args: {
		envID?: EnvironmentID;
		id: string;
		body: ContainerEdit;
	}): Promise<ContainerDetails> {
		return this.rest.post(this.rest.environmentPath(args.envID, `containers/${args.id}/edit`), {
			body: args.body,
			decode: ContainerDetails.decode
		});
	}

	commit(args: {
		envID?: EnvironmentID;
		id: string;
		body: ContainerCommitRequest;
	}): Promise<ContainerCommitResult> {
		return this.rest.post(this.rest.environmentPath(args.envID, `containers/${args.id}/commit`), {
			body: args.body
		});
	}

	generateCompose(args: {
		envID?: EnvironmentID;
		body: ContainerGenerateComposeRequest;
	}): Promise<ContainerGenerateComposeResponse> {
		return this.rest.post(this.rest.environmentPath(args.envID, 'containers/generate-compose'), {
			body: args.body
		});
	}

	delete(args: {
		envID?: EnvironmentID;
		id: string;
		force?: boolean;
		removeVolumes?: boolean;
	}): Promise<MessageResponse> {
		const query: QueryItem[] = [
			q('force', boolString(args.force ?? false)),
			q('volumes', boolString(args.removeVolumes ?? false))
		];
		return this.rest.delete(this.rest.environmentPath(args.envID, `containers/${args.id}`), {
			query,
			decode: MessageResponse.decode
		});
	}

	start(args: { envID?: EnvironmentID; id: string }): Promise<MessageResponse> {
		return this.lifecycle(args, 'start');
	}

	stop(args: { envID?: EnvironmentID; id: string }): Promise<MessageResponse> {
		return this.lifecycle(args, 'stop');
	}

	restart(args: { envID?: EnvironmentID; id: string }): Promise<MessageResponse> {
		return this.lifecycle(args, 'restart');
	}

	redeploy(args: { envID?: EnvironmentID; id: string }): Promise<ContainerDetails> {
		return this.rest.post(this.rest.environmentPath(args.envID, `containers/${args.id}/redeploy`), {
			decode: ContainerDetails.decode
		});
	}

	pause(args: { envID?: EnvironmentID; id: string }): Promise<MessageResponse> {
		return this.lifecycle(args, 'pause');
	}

	unpause(args: { envID?: EnvironmentID; id: string }): Promise<MessageResponse> {
		return this.lifecycle(args, 'unpause');
	}

	kill(args: { envID?: EnvironmentID; id: string; signal?: string }): Promise<MessageResponse> {
		return this.rest.post(this.rest.environmentPath(args.envID, `containers/${args.id}/kill`), {
			query: [q('signal', args.signal ?? 'SIGKILL')],
			decode: MessageResponse.decode
		});
	}

	setAutoUpdate(args: { envID?: EnvironmentID; id: string; enabled: boolean }): Promise<void> {
		return this.rest.putVoid(
			this.rest.environmentPath(args.envID, `containers/${args.id}/auto-update`),
			{
				body: { enabled: args.enabled }
			}
		);
	}

	downloadLogs(args: { envID?: EnvironmentID; id: string }): Promise<Uint8Array> {
		return this.rest.transport.downloadRaw(
			this.rest.environmentPath(args.envID, `containers/${args.id}/logs/download`)
		);
	}

	downloadLogsDownloadRequest(args: {
		envID?: EnvironmentID;
		id: string;
	}): Promise<ArcaneAuthorizedRequest> {
		return this.rest.transport.downloadRequest(
			this.rest.environmentPath(args.envID, `containers/${args.id}/logs/download`)
		);
	}

	logs(args: {
		envID?: EnvironmentID;
		id: string;
		follow?: boolean;
		tail?: string;
		since?: string;
		timestamps?: boolean;
	}): LogStream {
		const env = args.envID ?? this.rest.defaultEnvironmentID;
		const query: QueryItem[] = [
			q('follow', boolString(args.follow ?? true)),
			q('tail', args.tail ?? '100'),
			q('timestamps', boolString(args.timestamps ?? false))
		];
		if (args.since !== undefined) query.push(q('since', args.since));
		return new LogStream(
			this.rest.transport,
			`environments/${env}/ws/containers/${args.id}/logs`,
			query
		);
	}

	stats(args: { envID?: EnvironmentID; id: string }): StatsStream<ContainerStatsPayload> {
		const env = args.envID ?? this.rest.defaultEnvironmentID;
		return new StatsStream<ContainerStatsPayload>(
			this.rest.transport,
			`environments/${env}/ws/containers/${args.id}/stats`,
			[],
			ContainerStatsPayload.decode
		);
	}

	exec(args: {
		envID?: EnvironmentID;
		id: string;
		shell?: string;
		size?: TerminalSize;
	}): Promise<TerminalSession> {
		const env = args.envID ?? this.rest.defaultEnvironmentID;
		return TerminalSession.connect(
			this.rest.transport,
			`environments/${env}/ws/containers/${args.id}/terminal`,
			args.shell ?? '/bin/sh',
			this.rest.transport.webSocketConfig,
			args.size
		);
	}

	private lifecycle(
		args: { envID?: EnvironmentID; id: string },
		action: string
	): Promise<MessageResponse> {
		return this.rest.post(
			this.rest.environmentPath(args.envID, `containers/${args.id}/${action}`),
			{
				decode: MessageResponse.decode
			}
		);
	}
}
