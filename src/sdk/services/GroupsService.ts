import { q, type QueryItem } from '../client/url';
import type { RESTService } from '../http/RESTService';
import type { SortOrder } from '../models/base/pagination';
import {
	Group,
	type CreateGroup,
	type CreateGroupIdpMapping,
	type GroupIdpMapping,
	type GroupMember,
	type GroupRoleAssignment,
	type UpdateGroup
} from '../models/group/Group';
import type { UserAssignmentInput } from '../models/role/RoleAssignment';
import type { PaginatedResponse } from '../pagination/PaginatedResponse';

export class GroupsService {
	private readonly rest: RESTService;

	constructor(rest: RESTService) {
		this.rest = rest;
	}

	listPaginated(
		args: { search?: string; sort?: string; order?: SortOrder; start?: number; limit?: number } = {}
	): Promise<PaginatedResponse<Group>> {
		const query: QueryItem[] = [];
		if (args.search !== undefined && args.search !== '') query.push(q('search', args.search));
		if (args.sort !== undefined) query.push(q('sort', args.sort));
		if (args.order !== undefined) query.push(q('order', args.order));
		return this.rest.transport.paginated('groups', {
			start: args.start ?? 0,
			limit: args.limit ?? 20,
			query,
			decode: Group.decode
		});
	}

	get(args: { id: string }): Promise<Group> {
		return this.rest.get(`groups/${args.id}`, { decode: Group.decode });
	}

	create(args: { body: CreateGroup }): Promise<Group> {
		return this.rest.post('groups', { body: args.body, decode: Group.decode });
	}

	update(args: { id: string; body: UpdateGroup }): Promise<Group> {
		return this.rest.patch(`groups/${args.id}`, { body: args.body, decode: Group.decode });
	}

	delete(args: { id: string }): Promise<void> {
		return this.rest.deleteVoid(`groups/${args.id}`);
	}

	members(args: { id: string }): Promise<GroupMember[]> {
		return this.rest.get(`groups/${args.id}/members`);
	}

	setMembers(args: { id: string; userIds: string[] }): Promise<GroupMember[]> {
		return this.rest.put(`groups/${args.id}/members`, { body: { userIds: args.userIds } });
	}

	roleAssignments(args: { id: string }): Promise<GroupRoleAssignment[]> {
		return this.rest.get(`groups/${args.id}/roles`);
	}

	setRoleAssignments(args: {
		id: string;
		assignments: UserAssignmentInput[];
	}): Promise<GroupRoleAssignment[]> {
		return this.rest.put(`groups/${args.id}/roles`, {
			body: { assignments: args.assignments }
		});
	}

	idpMappings(args: { groupId?: string } = {}): Promise<GroupIdpMapping[]> {
		const query: QueryItem[] = [];
		if (args.groupId !== undefined) query.push(q('groupId', args.groupId));
		return this.rest.get('groups/idp-mappings', { query });
	}

	createIdpMapping(args: { body: CreateGroupIdpMapping }): Promise<GroupIdpMapping> {
		return this.rest.post('groups/idp-mappings', { body: args.body });
	}

	deleteIdpMapping(args: { id: string }): Promise<void> {
		return this.rest.deleteVoid(`groups/idp-mappings/${args.id}`);
	}
}
