import { PaginationLoader } from '@/core/networking/pagination-loader';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { ArcaneConflictError, ArcaneValidationError } from '@/sdk/errors/ArcaneError';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { Group } from '@/sdk/models/group/Group';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { Permission } from '@/sdk/models/role/Permission';
import { Role } from '@/sdk/models/role/Role';
import { RoleAssignment, RoleAssignmentSource } from '@/sdk/models/role/RoleAssignment';
import { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { systemColors } from '@/theme/colors';

import { projectNameKey } from './rbac-scope';

export function roleDisplayName(role: Role): string {
	return role.name === '' ? role.id : role.name;
}

export function roleSystemImage(role: Role): string {
	switch (role.id) {
		case Role.BuiltIn.admin:
			return 'lock.shield.fill';
		case Role.BuiltIn.editor:
		case Role.BuiltIn.noShellEditor:
			return 'pencil.circle.fill';
		case Role.BuiltIn.deployer:
			return 'shippingbox.fill';
		case Role.BuiltIn.monitor:
			return 'eye.fill';
		case Role.BuiltIn.viewer:
			return 'doc.text.fill';
		default:
			return 'person.crop.rectangle.fill';
	}
}

export function roleIconColor(role: Role): string {
	switch (role.id) {
		case Role.BuiltIn.admin:
			return systemColors.indigo;
		case Role.BuiltIn.editor:
		case Role.BuiltIn.noShellEditor:
			return systemColors.blue;
		case Role.BuiltIn.deployer:
			return systemColors.orange;
		case Role.BuiltIn.monitor:
			return systemColors.teal;
		case Role.BuiltIn.viewer:
			return systemColors.gray;
		default:
			return systemColors.purple;
	}
}

export function assignmentKey(assignment: { roleId: string; environmentId?: string }): string {
	return `${assignment.roleId}#${assignment.environmentId ?? 'global'}`;
}

export function isManualAssignment(assignment: RoleAssignment): boolean {
	return RoleAssignment.sourceKind(assignment) === RoleAssignmentSource.manual;
}

export function displayScopeLabel(
	environmentId: string | undefined,
	environments: Environment[]
): string {
	if (environmentId === undefined) return 'Global';
	const environment = environments.find((env) => env.id === environmentId);
	if (environment) return environment.name ?? `Agent ${environmentId}`;
	return `Agent ${environmentId}`;
}

export function environmentPickerName(environment: Environment): string {
	return environment.name ?? `Agent ${environment.id}`;
}

export function formatValidationFields(fields: Record<string, string[]>): string {
	return Object.entries(fields)
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([key, messages]) => `${key}: ${messages.join(', ')}`)
		.join('\n');
}

export function validationFields(error: unknown): Record<string, string[]> | undefined {
	return error instanceof ArcaneValidationError ? error.fields : undefined;
}

export function conflictMessage(error: unknown): { message: string | undefined } | undefined {
	return error instanceof ArcaneConflictError ? { message: error.conflictMessage } : undefined;
}

export function useCanManageRoles(): boolean {
	const user = useClientManager((s) => s.currentUser);
	if (!user) return false;
	return User.isGlobalAdmin(user) || User.hasPermission(user, Permission.Roles.list);
}

export function useCanManageOIDCMappings(): boolean {
	const user = useClientManager((s) => s.currentUser);
	if (!user) return false;
	return User.isGlobalAdmin(user);
}

export function useIsGlobalAdmin(): boolean {
	const user = useClientManager((s) => s.currentUser);
	return user ? User.isGlobalAdmin(user) : false;
}

export function useSupportsGroups(): boolean {
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const manifest = useClientManager((s) => s.permissionsManifest);
	return isV3 && Group.isSupported(manifest);
}

export function collectAllProjects(
	client: ArcaneClient,
	environmentID: string
): Promise<ProjectDetails[]> {
	return PaginationLoader.collect(async (start, limit) => {
		const response = await client.projects.list({
			envID: environmentID,
			query: { start, limit, sortBy: 'name', sortOrder: 'asc' },
			archived: 'all'
		});
		return { items: response.data, pagination: response.pagination };
	});
}

export async function collectProjectNames(
	client: ArcaneClient,
	environmentIDs: readonly string[]
): Promise<Map<string, string>> {
	const names = new Map<string, string>();
	const results = await Promise.all(
		environmentIDs.map((id) =>
			collectAllProjects(client, id)
				.then((projects) => ({ id, projects }))
				.catch(() => ({ id, projects: [] as ProjectDetails[] }))
		)
	);
	for (const { id, projects } of results) {
		for (const project of projects) names.set(projectNameKey(id, project.id), project.name);
	}
	return names;
}

export function collectAllRoles(client: ArcaneClient): Promise<Role[]> {
	return PaginationLoader.collect(async (start, limit) => {
		const response = await client.roles.listPaginated({ start, limit });
		return { items: response.data, pagination: response.pagination };
	});
}

export function collectAllEnvironments(client: ArcaneClient): Promise<Environment[]> {
	return PaginationLoader.collect(async (start, limit) => {
		const response = await client.environments.list({
			query: { start, limit, sortBy: 'name', sortOrder: 'asc' }
		});
		return { items: response.data, pagination: response.pagination };
	});
}

export type AssignmentScope = 'global' | 'environment';

export const assignmentScopeOptions: { value: AssignmentScope; label: string }[] = [
	{ value: 'global', label: 'Global' },
	{ value: 'environment', label: 'Specific Agent' }
];
