import { ResourceScopeType } from '@/sdk/models/role/ResourceScope';
import type { UserAssignmentInput } from '@/sdk/models/role/RoleAssignment';

export type ScopedAssignment = {
	id: string;
	roleId: string;
	environmentId?: string;
	resourceType?: UserAssignmentInput['resourceType'];
	resourceId?: string;
	source: string;
};

export type ResourceScopeChoice = '' | (typeof ResourceScopeType.knownCases)[number];

export const resourceScopeOptions: { value: ResourceScopeChoice; label: string }[] = [
	{ value: '', label: 'All Resources' },
	...ResourceScopeType.knownCases.map((value) => ({
		value,
		label: ResourceScopeType.label(value)
	}))
];

export function isManualSource(source: string): boolean {
	return source === 'manual';
}

export function sourceCaption(source: string): string | undefined {
	switch (source) {
		case 'oidc':
			return 'From SSO';
		case 'ldap':
			return 'From LDAP';
		default:
			return undefined;
	}
}

export function mappingSourceLabel(source: string): string {
	switch (source) {
		case 'manual':
			return 'Manual';
		case 'env':
			return 'Environment variable';
		default:
			return source;
	}
}

export function toAssignmentInput(assignment: UserAssignmentInput): UserAssignmentInput {
	const input: UserAssignmentInput = { roleId: assignment.roleId };
	if (assignment.environmentId !== undefined) input.environmentId = assignment.environmentId;
	if (
		assignment.environmentId !== undefined &&
		assignment.resourceType !== undefined &&
		assignment.resourceId !== undefined &&
		assignment.resourceId !== ''
	) {
		input.resourceType = assignment.resourceType;
		input.resourceId = assignment.resourceId;
	}
	return input;
}

export function sameAssignment(lhs: UserAssignmentInput, rhs: UserAssignmentInput): boolean {
	return (
		lhs.roleId === rhs.roleId &&
		lhs.environmentId === rhs.environmentId &&
		lhs.resourceType === rhs.resourceType &&
		lhs.resourceId === rhs.resourceId
	);
}

export function manualAssignmentInputs(assignments: readonly ScopedAssignment[]) {
	return assignments
		.filter((assignment) => isManualSource(assignment.source))
		.map(toAssignmentInput);
}

export function withAddedAssignment(
	assignments: readonly ScopedAssignment[],
	added: UserAssignmentInput
): UserAssignmentInput[] {
	const inputs = manualAssignmentInputs(assignments);
	const normalized = toAssignmentInput(added);
	if (!inputs.some((input) => sameAssignment(input, normalized))) inputs.push(normalized);
	return inputs;
}

export function withoutAssignment(
	assignments: readonly ScopedAssignment[],
	removedID: string
): UserAssignmentInput[] {
	return manualAssignmentInputs(assignments.filter((assignment) => assignment.id !== removedID));
}

export function projectNameKey(environmentId: string, projectId: string): string {
	return `${environmentId}/${projectId}`;
}

export function resourceScopeCaption(
	assignment: Pick<ScopedAssignment, 'environmentId' | 'resourceType' | 'resourceId'>,
	projectNames: ReadonlyMap<string, string>
): string | undefined {
	const { environmentId, resourceType, resourceId } = assignment;
	if (resourceType === undefined || resourceId === undefined) return undefined;
	const name =
		resourceType === ResourceScopeType.project && environmentId !== undefined
			? (projectNames.get(projectNameKey(environmentId, resourceId)) ?? resourceId)
			: resourceId;
	return `${ResourceScopeType.label(resourceType)}: ${name}`;
}

export function environmentsWithProjectScopes(assignments: readonly ScopedAssignment[]): string[] {
	const ids = new Set<string>();
	for (const assignment of assignments) {
		if (
			assignment.environmentId !== undefined &&
			assignment.resourceType === ResourceScopeType.project
		) {
			ids.add(assignment.environmentId);
		}
	}
	return [...ids].sort();
}

export function mergedMemberIDs(
	manualMemberIDs: readonly string[],
	added: Iterable<string>
): string[] {
	const out = [...manualMemberIDs];
	const seen = new Set(out);
	for (const id of added) {
		if (seen.has(id)) continue;
		seen.add(id);
		out.push(id);
	}
	return out;
}

export function toggledSelection(selection: ReadonlySet<string>, id: string): Set<string> {
	const next = new Set(selection);
	if (next.has(id)) next.delete(id);
	else next.add(id);
	return next;
}
