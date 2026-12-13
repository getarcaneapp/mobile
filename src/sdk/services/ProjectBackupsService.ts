import type { ArcaneAuthorizedRequest } from '../client/ArcaneTransport';
import type { EnvironmentID } from '../client/environment';
import { q } from '../client/url';
import { RESTService } from '../http/RESTService';
import { decodeArray } from '../models/base/decoding';
import { MessageResponse } from '../models/base/message';
import type { BackupRunAccepted } from '../models/backup/BackupRunAccepted';
import {
	GlobalProjectBackupOption,
	GlobalProjectBackupPolicyCollection,
	type UpdateGlobalProjectBackupPolicy
} from '../models/project/GlobalProjectBackup';
import { ProjectCreateResponse } from '../models/project/Project';
import {
	ProjectBackup,
	ProjectBackupPolicyCollection,
	ProjectExportOptions,
	type CreateProjectBackupRequest,
	type DiscoverProjectBackupsRequest,
	type ExportProjectArchive,
	type ImportProjectArchive,
	type RestoreProjectBackupAsNewRequest,
	type RestoreProjectBackupRequest,
	type UpdateProjectBackupPolicy
} from '../models/project/ProjectBackup';
import type { UploadSession } from '../models/upload/UploadSession';
import type { DiscoverVolumeBackupsResponse } from '../models/volume/Backup';
import type { PaginatedResponse } from '../pagination/PaginatedResponse';

const LONG_RUNNING_TIMEOUT_MS = 30 * 60 * 1000;

export class ProjectBackupsService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	private longRunning(): RESTService {
		return new RESTService(
			this.rest.transport.withTimeout(LONG_RUNNING_TIMEOUT_MS),
			this.rest.defaultEnvironmentID
		);
	}

	private projectPath(envID: EnvironmentID | undefined, projectID: string, suffix = '') {
		return this.rest.environmentPath(envID, `projects/${encodeURIComponent(projectID)}${suffix}`);
	}

	backupOptions(args: { envID?: EnvironmentID; projectID: string }): Promise<ProjectExportOptions> {
		return this.rest.get(this.projectPath(args.envID, args.projectID, '/backup-options'), {
			decode: ProjectExportOptions.decode
		});
	}

	list(args: {
		envID?: EnvironmentID;
		projectID: string;
		start?: number;
		limit?: number;
	}): Promise<PaginatedResponse<ProjectBackup>> {
		return this.rest.paginated(this.projectPath(args.envID, args.projectID, '/backups'), {
			start: args.start ?? 0,
			limit: args.limit ?? 20,
			decode: ProjectBackup.decode
		});
	}

	get(args: {
		envID?: EnvironmentID;
		projectID: string;
		backupID: string;
	}): Promise<ProjectBackup> {
		return this.rest.get(
			this.projectPath(args.envID, args.projectID, `/backups/${encodeURIComponent(args.backupID)}`),
			{ decode: ProjectBackup.decode }
		);
	}

	create(args: {
		envID?: EnvironmentID;
		projectID: string;
		request: CreateProjectBackupRequest;
	}): Promise<ProjectBackup> {
		return this.rest.post(this.projectPath(args.envID, args.projectID, '/backups'), {
			body: args.request,
			decode: ProjectBackup.decode
		});
	}

	delete(args: {
		envID?: EnvironmentID;
		projectID: string;
		backupID: string;
	}): Promise<MessageResponse> {
		return this.rest.delete(
			this.projectPath(args.envID, args.projectID, `/backups/${encodeURIComponent(args.backupID)}`),
			{ decode: MessageResponse.decode }
		);
	}

	restore(args: {
		envID?: EnvironmentID;
		projectID: string;
		backupID: string;
		request: RestoreProjectBackupRequest;
	}): Promise<MessageResponse> {
		return this.rest.post(
			this.projectPath(
				args.envID,
				args.projectID,
				`/backups/${encodeURIComponent(args.backupID)}/restore`
			),
			{ body: args.request, decode: MessageResponse.decode }
		);
	}

	restoreAsNew(args: {
		envID?: EnvironmentID;
		projectID: string;
		backupID: string;
		request: RestoreProjectBackupAsNewRequest;
	}): Promise<ProjectCreateResponse> {
		return this.longRunning().post(
			this.projectPath(
				args.envID,
				args.projectID,
				`/backups/${encodeURIComponent(args.backupID)}/restore-as-new`
			),
			{ body: args.request, decode: ProjectCreateResponse.decode }
		);
	}

	policies(args: {
		envID?: EnvironmentID;
		projectID: string;
	}): Promise<ProjectBackupPolicyCollection> {
		return this.rest.get(this.projectPath(args.envID, args.projectID, '/backups/policies'), {
			decode: ProjectBackupPolicyCollection.decode
		});
	}

	updatePolicies(args: {
		envID?: EnvironmentID;
		projectID: string;
		policies: UpdateProjectBackupPolicy[];
	}): Promise<ProjectBackupPolicyCollection> {
		return this.rest.put(this.projectPath(args.envID, args.projectID, '/backups/policies'), {
			body: { policies: args.policies },
			decode: ProjectBackupPolicyCollection.decode
		});
	}

	discover(args: {
		request: DiscoverProjectBackupsRequest;
	}): Promise<DiscoverVolumeBackupsResponse> {
		return this.rest.post('backups/projects/discover', { body: args.request });
	}

	globalPolicies(): Promise<GlobalProjectBackupPolicyCollection> {
		return this.rest.get('backups/projects/config', {
			decode: GlobalProjectBackupPolicyCollection.decode
		});
	}

	updateGlobalPolicies(args: {
		policies: UpdateGlobalProjectBackupPolicy[];
	}): Promise<GlobalProjectBackupPolicyCollection> {
		return this.rest.put('backups/projects/config', {
			body: { policies: args.policies },
			decode: GlobalProjectBackupPolicyCollection.decode
		});
	}

	globalOptions(): Promise<GlobalProjectBackupOption[]> {
		return this.rest.get('backups/projects/options', {
			decode: (raw) => (raw === undefined ? [] : decodeArray(GlobalProjectBackupOption.decode)(raw))
		});
	}

	runGlobal(args: { policyID: string }): Promise<BackupRunAccepted> {
		return this.rest.requestPayload('backups/projects/run', {
			body: { policyId: args.policyID }
		});
	}

	exportOptions(args: { envID?: EnvironmentID; projectID: string }): Promise<ProjectExportOptions> {
		return this.rest.get(this.projectPath(args.envID, args.projectID, '/export'), {
			decode: ProjectExportOptions.decode
		});
	}

	exportArchive(args: {
		envID?: EnvironmentID;
		projectID: string;
		request: ExportProjectArchive;
	}): Promise<UploadSession> {
		return this.longRunning().post(this.projectPath(args.envID, args.projectID, '/export'), {
			query: [q('attached', 'true')],
			body: args.request
		});
	}

	exportDownloadRequest(args: {
		envID?: EnvironmentID;
		session: UploadSession;
	}): Promise<ArcaneAuthorizedRequest> {
		return this.rest.transport.downloadRequest(
			this.rest.environmentPath(
				args.envID,
				`uploads/${args.session.kind}/${encodeURIComponent(args.session.id)}/download`
			)
		);
	}

	importArchive(args: {
		envID?: EnvironmentID;
		request: ImportProjectArchive;
	}): Promise<ProjectCreateResponse> {
		return this.longRunning().post(this.rest.environmentPath(args.envID, 'projects/import'), {
			query: [q('attached', 'true')],
			body: args.request,
			decode: ProjectCreateResponse.decode
		});
	}
}
