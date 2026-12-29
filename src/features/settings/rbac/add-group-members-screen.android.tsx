import { Stack } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import type { User } from '@/sdk/models/user/User';
import { colors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { AndroidToolbar } from '../shared/android-toolbar';
import { displayUsername } from '../users/use-users-list';

import { useAddGroupMembers } from './use-add-group-members';

type CandidateEntry = {
	key: string;
	type: 'user';
	user: User;
	isMember: boolean;
	isSelected: boolean;
	grouped: { isFirst: boolean; isLast: boolean };
};

function CandidateRow({
	entry,
	onToggle
}: {
	entry: CandidateEntry;
	onToggle: (user: User) => void;
}) {
	const { user } = entry;
	return (
		<Pressable
			onPress={() => onToggle(user)}
			disabled={entry.isMember}
			accessibilityRole="checkbox"
			accessibilityState={{ checked: entry.isSelected || entry.isMember, disabled: entry.isMember }}
			android_ripple={{ color: colors.separator as string }}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 64,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{displayUsername(user)}
				</Text>
				{user.email !== undefined ? (
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={1}>
						{user.email}
					</Text>
				) : null}
			</View>
			{entry.isMember ? (
				<Text style={[m3Type.labelLarge, { color: colors.secondaryLabel }]}>Member</Text>
			) : (
				<Icon
					name={entry.isSelected ? 'checkmark.square.fill' : 'square'}
					size={24}
					color={entry.isSelected ? m3.primary : m3.onSurfaceVariant}
				/>
			)}
		</Pressable>
	);
}

export function AddGroupMembersScreen() {
	const model = useAddGroupMembers();
	const { users } = model;
	const entries: CandidateEntry[] = users.map((user, index) => ({
		key: user.id,
		type: 'user',
		user,
		isMember: model.isMember(user),
		isSelected: model.isSelected(user),
		grouped: groupPosition(index, users.length)
	}));

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Add Members',
					headerSearchBarOptions: {
						placeholder: 'Search users',
						onChangeText: (event) => model.setSearchText(event.nativeEvent.text),
						onClose: () => model.setSearchText('')
					}
				}}
			/>
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'add',
						icon: 'checkmark',
						label: 'Add',
						disabled: !model.canSave,
						onPress: model.save
					}
				]}
			/>
			{model.isLoading && users.length === 0 ? (
				<View
					style={{
						flex: 1,
						alignItems: 'center',
						justifyContent: 'center',
						backgroundColor: colors.systemGroupedBackground
					}}
				>
					<ArcaneLoadingView label="Loading users…" />
				</View>
			) : (
				<FormErrorLayout error={model.formError}>
					<GroupedFlashList
						data={entries}
						extraData={model.selectedCount}
						renderEntry={(entry) => (
							<>
								{entry.grouped.isFirst ? null : (
									<View
										style={{ height: 0.5, marginLeft: 16, backgroundColor: colors.separator }}
									/>
								)}
								<CandidateRow entry={entry} onToggle={model.toggle} />
							</>
						)}
						footer={
							<PaginatedListFooter
								hasMore={model.hasMore}
								loadMoreError={model.loadMoreError}
								onRetry={() => void model.loadMore()}
								onLoadMore={() => void model.loadMore()}
							/>
						}
						onEndReached={
							model.hasMore && model.loadMoreError === undefined
								? () => void model.loadMore()
								: undefined
						}
						contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
					/>
				</FormErrorLayout>
			)}
		</>
	);
}
