import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import type { Group } from '@/sdk/models/group/Group';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { ResourceCountSectionHeader } from '@/ui/components/labels';
import { m3 } from '@/ui/components/material-colors';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';

import { ActionErrorAlert } from '../shared/action-error-alert';
import { AndroidToolbar } from '../shared/android-toolbar';
import { LongPressMenu } from '../shared/long-press-menu';

import { groupSummary, useGroupsList, type GroupsListModel } from './use-groups-list';

function GroupItem({ model, group }: { model: GroupsListModel; group: Group }) {
	return (
		<LongPressMenu
			title={group.name}
			onPress={() => model.openGroup(group)}
			accessibilityLabel={group.name}
			items={
				model.canManage
					? [
							{
								id: 'delete',
								title: 'Delete',
								destructive: true,
								onPress: () => model.requestDelete(group)
							}
						]
					: []
			}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 72,
				paddingHorizontal: 16,
				paddingVertical: 8
			}}
		>
			<RowIcon systemImage="person.3.fill" tint={systemColors.blue} />
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]} numberOfLines={1}>
					{group.name}
				</Text>
				{group.description ? (
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]} numberOfLines={2}>
						{group.description}
					</Text>
				) : null}
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]} numberOfLines={1}>
					{groupSummary(group)}
				</Text>
			</View>
			<Icon name="chevron.right" size={20} color={m3.onSurfaceVariant} />
		</LongPressMenu>
	);
}

export function GroupsDestination() {
	const model = useGroupsList();
	const [refreshing, setRefreshing] = useState(false);
	const { groups } = model;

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
	if (model.isLoading && groups.length === 0) {
		content = (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
				<ArcaneLoadingView label="Loading groups…" />
			</View>
		);
	} else if (model.errorMessage !== undefined && groups.length === 0) {
		content = (
			<UnavailableView
				title="Couldn't Load Groups"
				systemImage="exclamationmark.triangle"
				description={model.errorMessage}
				actions={[{ title: 'Try Again', onPress: () => void model.load() }]}
			/>
		);
	} else if (groups.length === 0) {
		content = (
			<UnavailableView
				title="No Groups"
				systemImage="person.3"
				description="Groups grant roles to every member at once."
				actions={model.canManage ? [{ title: 'Create Group', onPress: model.openCreate }] : []}
			/>
		);
	} else {
		content = (
			<GroupedFlashList
				data={groups.map((group, index) => ({
					key: group.id,
					type: 'group',
					group,
					grouped: groupPosition(index, groups.length)
				}))}
				renderEntry={(entry) => (
					<>
						{entry.grouped.isFirst ? null : (
							<View style={{ height: 0.5, marginLeft: 68, backgroundColor: colors.separator }} />
						)}
						<GroupItem model={model} group={entry.group} />
					</>
				)}
				header={
					<ResourceCountSectionHeader
						title="Groups"
						loadedCount={groups.length}
						totalCount={model.totalItems}
						hasMore={model.hasMore}
					/>
				}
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
				refreshControl={refreshControl}
				contentContainerStyle={{ paddingBottom: 32 }}
			/>
		);
	}

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Groups',
					headerSearchBarOptions: {
						placeholder: 'Search groups',
						onChangeText: (event) => model.setSearchText(event.nativeEvent.text),
						onClose: () => model.setSearchText('')
					}
				}}
			/>
			<AndroidToolbar
				items={
					model.canManage
						? [
								{
									kind: 'button',
									id: 'add',
									icon: 'plus',
									label: 'Create Group',
									onPress: model.openCreate
								}
							]
						: []
				}
			/>
			{groups.length > 0 ? (
				content
			) : (
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
					keyboardShouldPersistTaps="handled"
					refreshControl={refreshControl}
				>
					{content}
				</ScrollView>
			)}
			<ActionErrorAlert
				title="Couldn't Delete Group"
				message={model.actionErrorMessage}
				onDismiss={model.dismissActionError}
			/>
		</>
	);
}
