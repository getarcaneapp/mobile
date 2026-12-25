import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import { GroupMemberSource, type GroupMember } from '@/sdk/models/group/Group';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';
import { MaterialSectionHeader } from '@/ui/material/list';

import { ActionErrorAlert } from '../shared/action-error-alert';
import { AndroidToolbar } from '../shared/android-toolbar';
import { LongPressMenu } from '../shared/long-press-menu';

import { sourceCaption } from './rbac-scope';
import { memberDisplayName, useGroupMembers, type GroupMembersModel } from './use-group-members';

const rowStyle = {
	flexDirection: 'row',
	alignItems: 'center',
	gap: 16,
	minHeight: 72,
	paddingHorizontal: 16,
	paddingVertical: 8
} as const;

function MemberContent({ member }: { member: GroupMember }) {
	const source = sourceCaption(member.source);
	return (
		<>
			<RowIcon systemImage="person.fill" tint={systemColors.blue} />
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{memberDisplayName(member)}
				</Text>
				{member.email !== undefined ? (
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={1}>
						{member.email}
					</Text>
				) : null}
				{source !== undefined ? (
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{source}</Text>
				) : null}
			</View>
			{GroupMemberSource.isManual(member.source) ? null : (
				<Icon name="lock.fill" size={16} color={colors.tertiaryLabel} />
			)}
		</>
	);
}

function MemberItem({ model, member }: { model: GroupMembersModel; member: GroupMember }) {
	const name = memberDisplayName(member);
	if (!model.canRemove(member)) {
		return (
			<View style={rowStyle} accessible accessibilityLabel={name}>
				<MemberContent member={member} />
			</View>
		);
	}
	return (
		<LongPressMenu
			title={name}
			accessibilityLabel={name}
			items={[
				{
					id: 'remove',
					title: 'Remove',
					destructive: true,
					onPress: () => model.requestRemove(member)
				}
			]}
			style={rowStyle}
		>
			<MemberContent member={member} />
		</LongPressMenu>
	);
}

export function GroupMembersScreen() {
	const model = useGroupMembers();
	const [refreshing, setRefreshing] = useState(false);
	const { members } = model;

	const refreshControl = (
		<RefreshControl
			refreshing={refreshing}
			colors={[m3.primary as string]}
			onRefresh={() => {
				setRefreshing(true);
				void model.load().finally(() => setRefreshing(false));
			}}
		/>
	);

	let content;
	if (model.isLoading && members.length === 0) {
		content = (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
				<ArcaneLoadingView label="Loading members…" />
			</View>
		);
	} else if (model.errorMessage !== undefined && members.length === 0) {
		content = (
			<UnavailableView
				title="Couldn't Load Members"
				systemImage="exclamationmark.triangle"
				description={model.errorMessage}
				actions={[{ title: 'Try Again', onPress: () => void model.load() }]}
			/>
		);
	} else if (members.length === 0) {
		content = (
			<UnavailableView
				title="No Members"
				systemImage="person.2"
				description="Members receive every role assigned to this group."
				actions={model.canAdd ? [{ title: 'Add Members', onPress: model.openAdd }] : []}
			/>
		);
	} else {
		content = (
			<GroupedFlashList
				data={members.map((member, index) => ({
					key: member.id,
					type: 'member',
					member,
					grouped: groupPosition(index, members.length)
				}))}
				renderEntry={(entry) => (
					<>
						{entry.grouped.isFirst ? null : (
							<View style={{ height: 0.5, marginLeft: 68, backgroundColor: colors.separator }} />
						)}
						<MemberItem model={model} member={entry.member} />
					</>
				)}
				header={
					<MaterialSectionHeader
						title={members.length === 1 ? '1 Member' : `${members.length} Members`}
					/>
				}
				refreshControl={refreshControl}
				contentContainerStyle={{ paddingBottom: 32 }}
			/>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Members' }} />
			<AndroidToolbar
				items={
					model.canManage
						? [
								{
									kind: 'button',
									id: 'add',
									icon: 'plus',
									label: 'Add Members',
									disabled: !model.canAdd,
									onPress: model.openAdd
								}
							]
						: []
				}
			/>
			{members.length > 0 ? (
				content
			) : (
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
					refreshControl={refreshControl}
				>
					{content}
				</ScrollView>
			)}
			<ActionErrorAlert
				title="Couldn't Update Members"
				message={model.actionErrorMessage}
				onDismiss={model.dismissActionError}
			/>
		</>
	);
}
