import type { EnvironmentID } from '../client/environment';
import type { RESTService } from '../http/RESTService';
import { PatchDeployment, type PatchDeploymentDecision } from '../models/updater/PatchDeployment';
import {
	UpdaterOverview,
	UpdaterResult,
	type AutoUpdateRecord,
	type UpdaterOptions,
	type UpdaterStatus
} from '../models/updater/Updater';

export class UpdaterService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	run(args: { options?: UpdaterOptions; envID?: EnvironmentID } = {}): Promise<UpdaterResult> {
		return this.rest.post(this.rest.environmentPath(args.envID, 'updater/run'), {
			body: args.options,
			decode: UpdaterResult.decode
		});
	}

	status(args: { envID?: EnvironmentID } = {}): Promise<UpdaterStatus> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'updater/status'));
	}

	history(args: { limit?: number; envID?: EnvironmentID } = {}): Promise<AutoUpdateRecord[]> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'updater/history'), {
			query: [{ name: 'limit', value: String(args.limit ?? 50) }]
		});
	}

	overview(args: { days?: number; envID?: EnvironmentID } = {}): Promise<UpdaterOverview> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'updater/overview'), {
			query: [{ name: 'days', value: String(args.days ?? 30) }],
			decode: UpdaterOverview.decode
		});
	}

	patchDeployments(args: { envID?: EnvironmentID } = {}): Promise<PatchDeployment[]> {
		return this.rest.get(this.rest.environmentPath(args.envID, 'updater/patches'), {
			decode: PatchDeployment.decodeList
		});
	}

	decidePatchDeployment(args: {
		id: string;
		decision: PatchDeploymentDecision;
		envID?: EnvironmentID;
	}): Promise<void> {
		return this.rest.postVoid(
			this.rest.environmentPath(args.envID, `updater/patches/${encodeURIComponent(args.id)}`),
			{ query: [{ name: 'action', value: args.decision }] }
		);
	}

	updateContainer(args: { containerId: string; envID?: EnvironmentID }): Promise<UpdaterResult> {
		return this.rest.post(
			this.rest.environmentPath(args.envID, `containers/${args.containerId}/update`),
			{
				decode: UpdaterResult.decode
			}
		);
	}
}
