import { D } from '../base/decoding';
import { Permission, permissionForGeneration, type PermissionGeneration } from '../role/Permission';
import { ResourceScopeType } from '../role/ResourceScope';
import { Role } from '../role/Role';
import type { RoleAssignmentSummary } from '../role/RoleAssignment';

export interface DashboardWidgetLayout {
	id: string;
	x?: number;
	y?: number;
	w?: number;
	h?: number;
	hidden?: boolean;
}

export interface TablePreferences {
	hiddenColumns?: string[];
	[key: string]: unknown;
}

export interface UserPreferences {
	themeMode?: string;
	applicationTheme?: string;
	accentColor?: string;
	iconCatalog?: string;
	oledMode?: boolean;
	glassEffectsEnabled?: boolean;
	animationsEnabled?: boolean;
	sidebarHoverExpansion?: boolean;
	keyboardShortcutsEnabled?: boolean;
	mobileNavigationMode?: string;
	mobileNavigationShowLabels?: boolean;
	defaultLandingPage?: string;
	defaultProjectEditorLayout?: string;
	dashboardLayout?: DashboardWidgetLayout[];
	tablePreferences?: Record<string, TablePreferences>;
}

export interface ResourceGrant {
	type: string;
	id: string;
	permissions: string[];
}

export interface UserGroupSummary {
	id: string;
	name: string;
	source: string;
}

export interface ResourceRef {
	type: string;
	id: string;
}

export interface User {
	id: string;
	username: string;
	displayName?: string;
	email?: string;
	roles: string[];
	canDelete: boolean;
	oidcSubjectId?: string;
	ldapId?: string;
	disabled?: boolean;
	groups?: UserGroupSummary[];
	locale?: string;
	createdAt?: string;
	updatedAt?: string;
	requiresPasswordChange: boolean;
	roleAssignments?: RoleAssignmentSummary[];
	permissionsByEnv?: Record<string, string[]>;
	resourcePermissionsByEnv?: Record<string, ResourceGrant[]>;
	serverIsGlobalAdmin?: boolean;
	preferences?: UserPreferences;
}

function decodeRoleAssignmentSummary(raw: unknown): RoleAssignmentSummary {
	const o = D.object(raw, 'RoleAssignmentSummary');
	return {
		roleId: D.string(o, 'roleId'),
		roleName: D.optString(o, 'roleName'),
		environmentId: D.optString(o, 'environmentId'),
		resourceType: D.optString(o, 'resourceType'),
		resourceId: D.optString(o, 'resourceId'),
		source: D.string(o, 'source')
	};
}

function decodeResourceGrant(raw: unknown): ResourceGrant {
	const o = D.object(raw, 'ResourceGrant');
	return {
		type: D.string(o, 'type'),
		id: D.string(o, 'id'),
		permissions: D.optArray(o, 'permissions', D.str) ?? []
	};
}

function decodeGroupSummary(raw: unknown): UserGroupSummary {
	const o = D.object(raw, 'UserGroupSummary');
	return {
		id: D.string(o, 'id'),
		name: D.optString(o, 'name') ?? '',
		source: D.optString(o, 'source') ?? 'manual'
	};
}

function resourceGrantAllows(
	grant: ResourceGrant,
	permission: string,
	types: readonly string[]
): boolean {
	return types.includes(grant.type) && grant.permissions.includes(permission);
}

function hasAnyResourceGrant(user: User, permission: string, environmentID: string | undefined) {
	if (environmentID === undefined || environmentID === User.globalPermissionsKey) return false;
	const types = ResourceScopeType.forPermission(permission);
	if (types.length === 0) return false;
	const grants = user.resourcePermissionsByEnv?.[environmentID];
	return grants?.some((grant) => resourceGrantAllows(grant, permission, types)) ?? false;
}

function hasExactResourceGrant(
	user: User,
	permission: string,
	environmentID: string,
	resource: ResourceRef
): boolean {
	const types = ResourceScopeType.forPermission(permission);
	if (!types.includes(resource.type) || resource.id === '') return false;
	const grants = user.resourcePermissionsByEnv?.[environmentID];
	return (
		grants?.some(
			(grant) =>
				grant.id === resource.id &&
				grant.type === resource.type &&
				grant.permissions.includes(permission)
		) ?? false
	);
}

export const User = {
	decode(this: void, raw: unknown): User {
		const o = D.object(raw, 'User');
		const decodedRoles = D.optArray(o, 'roles', D.str);
		const decodedAssignments = D.optArray(o, 'roleAssignments', decodeRoleAssignmentSummary);
		const decodedPerms = D.optRecord(o, 'permissionsByEnv', (value) =>
			D.array({ value }, 'value', D.str)
		);
		const decodedResourcePerms = D.optRecord(o, 'resourcePermissionsByEnv', (value) =>
			D.array({ value }, 'value', decodeResourceGrant)
		);
		let roles: string[];
		if (decodedRoles) {
			roles = decodedRoles;
		} else if (decodedAssignments) {
			const seen = new Set<string>();
			roles = [];
			for (const assignment of decodedAssignments) {
				if (assignment.resourceId !== undefined) continue;
				if (!seen.has(assignment.roleId)) {
					seen.add(assignment.roleId);
					roles.push(assignment.roleId);
				}
			}
		} else {
			roles = [];
		}
		return {
			id: D.string(o, 'id'),
			username: D.string(o, 'username'),
			displayName: D.optString(o, 'displayName'),
			email: D.optString(o, 'email'),
			roles,
			canDelete: D.optBoolean(o, 'canDelete') ?? false,
			oidcSubjectId: D.optString(o, 'oidcSubjectId'),
			ldapId: D.optString(o, 'ldapId'),
			disabled: D.optBoolean(o, 'disabled'),
			groups: D.optArray(o, 'groups', decodeGroupSummary),
			locale: D.optString(o, 'locale'),
			createdAt: D.optString(o, 'createdAt'),
			updatedAt: D.optString(o, 'updatedAt'),
			requiresPasswordChange: D.optBoolean(o, 'requiresPasswordChange') ?? false,
			roleAssignments: decodedAssignments,
			permissionsByEnv: decodedPerms,
			resourcePermissionsByEnv: decodedResourcePerms,
			serverIsGlobalAdmin: D.optBoolean(o, 'isGlobalAdmin'),
			preferences: D.optNested(o, 'preferences', D.cast<UserPreferences>)
		};
	},

	encode(this: void, user: User): Record<string, unknown> {
		const { serverIsGlobalAdmin, ...rest } = user;
		return { ...rest, isGlobalAdmin: serverIsGlobalAdmin };
	},

	globalPermissionsKey: 'global',

	isGlobalAdmin(this: void, user: User): boolean {
		if (user.serverIsGlobalAdmin !== undefined) return user.serverIsGlobalAdmin;
		if (user.roleAssignments !== undefined) {
			const adminGlobally = user.roleAssignments.some(
				(assignment) =>
					assignment.roleId === Role.BuiltIn.admin &&
					assignment.environmentId === undefined &&
					assignment.resourceId === undefined
			);
			if (adminGlobally) return true;
		}
		if (user.permissionsByEnv?.[User.globalPermissionsKey]?.includes(Permission.sudo)) {
			return true;
		}
		return user.roles.includes('admin');
	},

	isAdmin(this: void, user: User): boolean {
		return User.isGlobalAdmin(user);
	},

	permissions(this: void, user: User, envID?: string): Set<string> {
		const perms = user.permissionsByEnv;
		if (perms !== undefined) {
			const out = new Set(perms[User.globalPermissionsKey] ?? []);
			if (envID !== undefined) {
				for (const permission of perms[envID] ?? []) out.add(permission);
			}
			return out;
		}
		return User.isGlobalAdmin(user) ? new Set([Permission.sudo]) : new Set();
	},

	hasPermission(
		this: void,
		user: User,
		perm: string,
		environmentID?: string,
		generation?: PermissionGeneration
	): boolean {
		const bucket = User.permissions(user, environmentID);
		if (bucket.has(Permission.sudo) || bucket.has(perm)) return true;
		const translated = permissionForGeneration(perm, generation);
		if (translated !== perm && bucket.has(translated)) return true;
		return hasAnyResourceGrant(user, translated, environmentID);
	},

	hasResourcePermission(
		this: void,
		user: User,
		perm: string,
		environmentID: string,
		resources: readonly ResourceRef[],
		generation?: PermissionGeneration
	): boolean {
		const bucket = User.permissions(user, environmentID);
		if (bucket.has(Permission.sudo) || bucket.has(perm)) return true;
		const translated = permissionForGeneration(perm, generation);
		if (translated !== perm && bucket.has(translated)) return true;
		return resources.some((resource) =>
			hasExactResourceGrant(user, translated, environmentID, resource)
		);
	},

	hasPermissionInAnyScope(this: void, user: User, perm: string): boolean {
		const permissionsByEnv = user.permissionsByEnv;
		if (permissionsByEnv === undefined) return User.isGlobalAdmin(user);
		const scoped = Object.values(permissionsByEnv).some(
			(permissions) => permissions.includes(Permission.sudo) || permissions.includes(perm)
		);
		if (scoped) return true;
		const types = ResourceScopeType.forPermission(perm);
		if (types.length === 0) return false;
		return Object.values(user.resourcePermissionsByEnv ?? {}).some((grants) =>
			grants.some((grant) => resourceGrantAllows(grant, perm, types))
		);
	},

	accessibleEnvironmentIDs(this: void, user: User): string[] {
		const ids = new Set<string>();
		for (const [id, permissions] of Object.entries(user.permissionsByEnv ?? {})) {
			if (id !== User.globalPermissionsKey && permissions.length > 0) ids.add(id);
		}
		for (const [id, grants] of Object.entries(user.resourcePermissionsByEnv ?? {})) {
			if (grants.some((grant) => grant.permissions.length > 0)) ids.add(id);
		}
		return [...ids];
	},

	isLdapManaged(this: void, user: User): boolean {
		return user.ldapId !== undefined && user.ldapId !== '';
	},

	hasAnyPermission(
		this: void,
		user: User,
		perms: string[],
		environmentID?: string,
		generation?: PermissionGeneration
	): boolean {
		return perms.some((perm) => User.hasPermission(user, perm, environmentID, generation));
	}
} as const;

export interface CreateUser {
	username: string;
	password: string;
	displayName?: string;
	email?: string;
	roles?: string[];
	locale?: string;
}

export interface UpdateUser {
	username?: string;
	displayName?: string;
	email?: string;
	roles?: string[];
	locale?: string;
	password?: string;
}
