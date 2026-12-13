import type { ISODateString } from '../base/date';
import { D } from '../base/decoding';
import type { PermissionsManifest } from '../role/PermissionsManifest';
import type { UserAssignmentInput } from '../role/RoleAssignment';

export type GroupMemberSource = 'manual' | 'oidc' | 'ldap' | (string & {});

export const GroupMemberSource = {
	manual: 'manual',
	oidc: 'oidc',
	ldap: 'ldap',

	isManual(this: void, value: string): boolean {
		return value === GroupMemberSource.manual;
	},

	label(this: void, value: string): string {
		switch (value) {
			case 'oidc':
				return 'SSO';
			case 'ldap':
				return 'LDAP';
			case 'manual':
				return 'Manual';
			default:
				return value;
		}
	}
} as const;

export interface Group {
	id: string;
	name: string;
	description?: string;
	memberCount: number;
	roleAssignmentCount: number;
	createdAt: ISODateString;
	updatedAt?: ISODateString;
}

export const Group = {
	decode(this: void, raw: unknown): Group {
		const o = D.object(raw, 'Group');
		return {
			id: D.string(o, 'id'),
			name: D.optString(o, 'name') ?? '',
			description: D.optString(o, 'description'),
			memberCount: D.optInt(o, 'memberCount') ?? 0,
			roleAssignmentCount: D.optInt(o, 'roleAssignmentCount') ?? 0,
			createdAt: D.optString(o, 'createdAt') ?? '',
			updatedAt: D.optString(o, 'updatedAt')
		};
	},

	accessSurfaceID: 'settings.category.groups',

	isSupported(this: void, manifest: PermissionsManifest | undefined): boolean {
		if (!manifest) return false;
		return (
			manifest.accessSurfaces.some((surface) => surface.id === Group.accessSurfaceID) ||
			manifest.resources.some((resource) => resource.key === 'groups')
		);
	}
} as const;

export interface GroupMember {
	id: string;
	groupId: string;
	userId: string;
	username: string;
	displayName?: string;
	email?: string;
	source: GroupMemberSource;
	createdAt: ISODateString;
}

export interface GroupRoleAssignment {
	id: string;
	groupId: string;
	roleId: string;
	environmentId?: string;
	resourceType?: string;
	resourceId?: string;
	source: string;
	createdAt: ISODateString;
}

export interface GroupIdpMapping {
	id: string;
	claimValue: string;
	groupId: string;
	source: string;
	createdAt: ISODateString;
	updatedAt?: ISODateString;
}

export interface CreateGroup {
	name: string;
	description?: string;
	memberUserIds?: string[];
	roleAssignments?: UserAssignmentInput[];
}

export interface UpdateGroup {
	name?: string;
	description?: string;
}

export interface CreateGroupIdpMapping {
	claimValue: string;
	groupId: string;
}
