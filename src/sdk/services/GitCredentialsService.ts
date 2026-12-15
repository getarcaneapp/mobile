import type { RESTService } from '../http/RESTService';
import type {
	CreateGitCredential,
	GitCredential,
	UpdateGitCredential
} from '../models/gitOps/GitCredential';

export class GitCredentialsService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	list(): Promise<GitCredential[]> {
		return this.rest.get('gitops/credentials');
	}

	create(args: { body: CreateGitCredential }): Promise<GitCredential> {
		return this.rest.post('gitops/credentials', { body: args.body });
	}

	update(args: { id: string; body: UpdateGitCredential }): Promise<GitCredential> {
		return this.rest.patch(`gitops/credentials/${encodeURIComponent(args.id)}`, {
			body: args.body
		});
	}

	delete(args: { id: string }): Promise<void> {
		return this.rest.deleteVoid(`gitops/credentials/${encodeURIComponent(args.id)}`);
	}
}
