import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { withCleanup } from '@/core/with-cleanup';
import { friendlyErrorMessage } from '@/core/errors';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import type { Role } from '@/sdk/models/role/Role';
import type { UserAssignmentInput } from '@/sdk/models/role/RoleAssignment';
import type { User } from '@/sdk/models/user/User';
import { useClientManager } from '@/stores/client-manager';
import { singleActionConfig, useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import {
	collectAllEnvironments,
	collectAllRoles,
	collectProjectNames,
	conflictMessage,
	displayScopeLabel,
	roleDisplayName,
	useIsGlobalAdmin
} from './rbac-models';
import {
	environmentsWithProjectScopes,
	isManualSource,
	resourceScopeCaption,
	withoutAssignment,
	type ScopedAssignment
} from './rbac-scope';
import type { AddRoleAssignmentPayload } from './use-add-role-assignment';

export type UserRoleAssignmentsPayload = { user: User };

export type AssignmentSubject = { kind: 'user'; id: string } | { kind: 'group'; id: string };

export type AssignmentSection = { id: string; title: string; assignments: ScopedAssignment[] };

function fetchAssignments(
	client: ArcaneClient,
	subject: AssignmentSubject
): Promise<ScopedAssignment[]> {
	return subject.kind === 'group'
		? client.groups.roleAssignments({ id: subject.id })
		: client.users.getRoleAssignments({ userId: subject.id });
}

export function writeAssignments(
	client: ArcaneClient,
	subject: AssignmentSubject,
	assignments: UserAssignmentInput[]
): Promise<ScopedAssignment[]> {
	return subject.kind === 'group'
		? client.groups.setRoleAssignments({ id: subject.id, assignments })
		: client.users.setRoleAssignments({ userId: subject.id, assignments });
}

const emptyProjectNames: ReadonlyMap<string, string> = new Map();

export function useUserRoleAssignments() {
	const nav = useSettingsNavigation();
	const params = useLocalSearchParams<{ userId?: string; groupId?: string; token?: string }>();
	const [payload] = useState(() => settingsPayloads.get<UserRoleAssignmentsPayload>(params.token));
	const isGlobalAdmin = useIsGlobalAdmin();
	const groupId = params.groupId;
	const userId = payload?.user.id ?? params.userId;
	const subjectKind = groupId ? 'group' : 'user';
	const subjectId = groupId ?? userId;
	const canEdit = subjectKind === 'user' || isGlobalAdmin;

	const [assignments, setAssignments] = useState<ScopedAssignment[]>([]);
	const [availableRoles, setAvailableRoles] = useState<Role[]>([]);
	const [availableEnvironments, setAvailableEnvironments] = useState<Environment[]>([]);
	const [projectNames, setProjectNames] = useState<ReadonlyMap<string, string>>(emptyProjectNames);
	const [isLoading, setIsLoading] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [actionErrorMessage, setActionErrorMessage] = useState<string>();
	const [pendingRemoveAssignment, setPendingRemoveAssignment] = useState<ScopedAssignment>();
	const assignmentsRef = useRef(assignments);
	useLayoutEffect(() => {
		assignmentsRef.current = assignments;
	});

	const refreshProjectNames = useCallback((loaded: ScopedAssignment[]) => {
		const client = useClientManager.getState().client;
		const environmentIDs = environmentsWithProjectScopes(loaded);
		if (!client || environmentIDs.length === 0) return;
		void collectProjectNames(client, environmentIDs).then(setProjectNames);
	}, []);

	const load = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client || !subjectId) return;
		const subject: AssignmentSubject = { kind: subjectKind, id: subjectId };
		if (assignmentsRef.current.length === 0) setIsLoading(true);
		setErrorMessage(undefined);
		const rolesRequest = collectAllRoles(client).catch(() => [] as Role[]);
		const environmentsRequest = collectAllEnvironments(client).catch(() => [] as Environment[]);
		await withCleanup(
			async () => {
				try {
					const [loadedAssignments, roles, environments] = await Promise.all([
						fetchAssignments(client, subject),
						rolesRequest,
						environmentsRequest
					]);
					setAssignments(loadedAssignments);
					setAvailableRoles(roles);
					setAvailableEnvironments(environments);
					refreshProjectNames(loadedAssignments);
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	}, [subjectKind, subjectId, refreshProjectNames]);

	useEffect(() => {
		void load();
	}, [load]);

	const roleFor = (assignment: ScopedAssignment) =>
		availableRoles.find((role) => role.id === assignment.roleId);

	const remove = async (assignment: ScopedAssignment) => {
		const client = useClientManager.getState().client;
		if (!client || !subjectId) return;
		try {
			const updated = await writeAssignments(
				client,
				{ kind: subjectKind, id: subjectId },
				withoutAssignment(assignments, assignment.id)
			);
			setAssignments(updated);
			showToast(Toasts.success('Role assignment removed'));
		} catch (error) {
			const conflict = conflictMessage(error);
			setActionErrorMessage(
				conflict
					? (conflict.message ??
							'Cannot remove this assignment — at least one global administrator must remain.')
					: friendlyErrorMessage(error)
			);
		}
	};

	useItemDeleteConfirmation(pendingRemoveAssignment, setPendingRemoveAssignment, (assignment) => {
		const role = roleFor(assignment);
		const roleName = role ? roleDisplayName(role) : assignment.roleId;
		return singleActionConfig({
			title: 'Remove Assignment',
			message: `Remove the “${roleName}” role from this ${subjectKind}?`,
			icon: 'person.crop.circle.badge.minus',
			confirmTitle: 'Remove',
			dismissOnConfirm: false,
			onConfirm: () => void remove(assignment)
		});
	});

	const global = assignments.filter((assignment) => assignment.environmentId === undefined);
	const perEnvironment = new Map<string, ScopedAssignment[]>();
	for (const assignment of assignments) {
		if (assignment.environmentId === undefined) continue;
		const group = perEnvironment.get(assignment.environmentId) ?? [];
		group.push(assignment);
		perEnvironment.set(assignment.environmentId, group);
	}
	const sections: AssignmentSection[] = [
		...(global.length > 0 ? [{ id: 'global', title: 'Global', assignments: global }] : []),
		...[...perEnvironment.keys()]
			.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
			.map((envID) => ({
				id: envID,
				title: displayScopeLabel(envID, availableEnvironments),
				assignments: perEnvironment.get(envID) ?? []
			}))
	];

	const openAdd = () => {
		if (!subjectId) return;
		const subject: AssignmentSubject = { kind: subjectKind, id: subjectId };
		const handoff: AddRoleAssignmentPayload = {
			subject,
			availableRoles,
			availableEnvironments,
			existingAssignments: assignments,
			onSaved: load
		};
		nav.push('settings/rbac/add-role-assignment', { token: settingsPayloads.put(handoff) });
	};

	return {
		assignments,
		sections,
		availableRoles,
		subjectKind,
		isLoading,
		errorMessage,
		roleFor,
		scopeCaption: (assignment: ScopedAssignment) => resourceScopeCaption(assignment, projectNames),
		canRemove: (assignment: ScopedAssignment) => canEdit && isManualSource(assignment.source),
		canAdd: canEdit && availableRoles.length > 0,
		openAdd,
		load,
		requestRemove: setPendingRemoveAssignment,
		actionErrorMessage,
		dismissActionError: () => setActionErrorMessage(undefined)
	};
}

export type UserRoleAssignmentsModel = ReturnType<typeof useUserRoleAssignments>;
