import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { friendlyErrorMessage } from '@/core/errors';
import { withCleanup } from '@/core/with-cleanup';
import { GroupMemberSource, type Group, type GroupMember } from '@/sdk/models/group/Group';
import { useClientManager } from '@/stores/client-manager';
import { singleActionConfig, useItemDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { showToast, Toasts } from '@/ui/toast';

import { settingsPayloads, useSettingsNavigation } from '../shared/settings-routes';

import { conflictMessage, useIsGlobalAdmin } from './rbac-models';
import type { AddGroupMembersPayload } from './use-add-group-members';

export type GroupMembersPayload = { group: Group };

export function memberDisplayName(member: GroupMember): string {
	return member.displayName ? member.displayName : member.username;
}

export function manualMemberIDs(members: readonly GroupMember[]): string[] {
	return members
		.filter((member) => GroupMemberSource.isManual(member.source))
		.map((member) => member.userId);
}

export function useGroupMembers() {
	const nav = useSettingsNavigation();
	const params = useLocalSearchParams<{ groupId?: string; token?: string }>();
	const payload = settingsPayloads.usePayload<GroupMembersPayload>(params.token);
	const groupId = payload?.group.id ?? params.groupId;
	const canManage = useIsGlobalAdmin();

	const [members, setMembers] = useState<GroupMember[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [hasLoaded, setHasLoaded] = useState(false);
	const [errorMessage, setErrorMessage] = useState<string>();
	const [actionErrorMessage, setActionErrorMessage] = useState<string>();
	const [pendingRemoveMember, setPendingRemoveMember] = useState<GroupMember>();
	const membersRef = useRef(members);
	useLayoutEffect(() => {
		membersRef.current = members;
	});

	const load = useCallback(async () => {
		const client = useClientManager.getState().client;
		if (!client || !groupId) return;
		if (membersRef.current.length === 0) setIsLoading(true);
		setErrorMessage(undefined);
		await withCleanup(
			async () => {
				try {
					setMembers(await client.groups.members({ id: groupId }));
					setHasLoaded(true);
				} catch (error) {
					setErrorMessage(friendlyErrorMessage(error));
				}
			},
			() => setIsLoading(false)
		);
	}, [groupId]);

	useFocusEffect(
		useCallback(() => {
			void load();
		}, [load])
	);

	const remove = async (member: GroupMember) => {
		const client = useClientManager.getState().client;
		if (!client || !groupId) return;
		const remaining = manualMemberIDs(members).filter((id) => id !== member.userId);
		try {
			setMembers(await client.groups.setMembers({ id: groupId, userIds: remaining }));
			showToast(Toasts.success('Member removed'));
		} catch (error) {
			const conflict = conflictMessage(error);
			setActionErrorMessage(
				conflict
					? (conflict.message ??
							'Cannot remove this member — at least one global administrator must remain.')
					: friendlyErrorMessage(error)
			);
		}
	};

	useItemDeleteConfirmation(pendingRemoveMember, setPendingRemoveMember, (member) =>
		singleActionConfig({
			title: 'Remove Member',
			message: `Remove ${memberDisplayName(member)} from this group?`,
			icon: 'person.crop.circle.badge.minus',
			confirmTitle: 'Remove',
			dismissOnConfirm: false,
			onConfirm: () => void remove(member)
		})
	);

	const canAdd = canManage && hasLoaded;
	const openAdd = () => {
		if (!groupId || !canAdd) return;
		const handoff: AddGroupMembersPayload = {
			groupId,
			manualMemberIDs: manualMemberIDs(members),
			memberIDs: members.map((member) => member.userId),
			onSaved: load
		};
		nav.push('settings/rbac/add-group-members', { token: settingsPayloads.put(handoff) });
	};

	return {
		members,
		isLoading,
		errorMessage,
		canManage,
		canAdd,
		canRemove: (member: GroupMember) => canManage && GroupMemberSource.isManual(member.source),
		load,
		openAdd,
		requestRemove: setPendingRemoveMember,
		actionErrorMessage,
		dismissActionError: () => setActionErrorMessage(undefined)
	};
}

export type GroupMembersModel = ReturnType<typeof useGroupMembers>;
