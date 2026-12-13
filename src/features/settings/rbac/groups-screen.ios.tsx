import { Host } from '@/ui/host';
import {
	Button,
	ContextMenu,
	HStack,
	List,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	buttonStyle,
	contentShape,
	font,
	foregroundStyle,
	frame,
	listStyle,
	padding,
	refreshable,
	shapes,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';

import type { Group } from '@/sdk/models/group/Group';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DestructiveLabel, ResourceCountSectionHeader } from '@/ui/components/labels';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { RowIcon } from '@/ui/components/row-icon';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { DisclosureChevron } from '@/ui/settings-row';

import { ActionErrorAlert } from '../shared/action-error-alert';

import { groupSummary, useGroupsList, type GroupsListModel } from './use-groups-list';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function GroupRow({ group }: { group: Group }) {
	return (
		<HStack spacing={12} modifiers={[padding({ vertical: 2 })]}>
			<RowIcon systemImage="person.3.fill" tint={systemColors.blue} />
			<VStack alignment="leading" spacing={3}>
				<Text modifiers={[font({ textStyle: 'body' })]}>{group.name}</Text>
				{group.description ? (
					<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
						{group.description}
					</Text>
				) : null}
				<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>
					{groupSummary(group)}
				</Text>
			</VStack>
			<Spacer />
		</HStack>
	);
}

function GroupLink({ model, group }: { model: GroupsListModel; group: Group }) {
	const link = (
		<Button onPress={() => model.openGroup(group)} modifiers={[buttonStyle('plain')]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<GroupRow group={group} />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
	if (!model.canManage) return link;
	return (
		<ContextMenu>
			<ContextMenu.Trigger>{link}</ContextMenu.Trigger>
			<ContextMenu.Items>
				<Button
					role="destructive"
					onPress={() => model.requestDelete(group)}
					modifiers={[tint(systemColors.red)]}
				>
					<DestructiveLabel text="Delete" />
				</Button>
			</ContextMenu.Items>
		</ContextMenu>
	);
}

export function GroupsDestination() {
	const model = useGroupsList();
	const accent = useAccentColor();
	const { groups } = model;

	let content;
	if (model.isLoading && groups.length === 0) {
		content = (
			<VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
				<ArcaneLoadingViewSwiftUI label="Loading groups…" />
			</VStack>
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
			<List modifiers={[listStyle('insetGrouped'), refreshable(model.load)]}>
				<Section
					header={
						<ResourceCountSectionHeader
							title="Groups"
							loadedCount={groups.length}
							totalCount={model.totalItems}
							hasMore={model.hasMore}
						/>
					}
				>
					<List.ForEach data={groups} keyExtractor={stableItemKey} estimatedItemSize={72}>
						{({ item }) => <GroupLink model={model} group={item} />}
					</List.ForEach>
				</Section>
				<PaginatedListFooter
					hasMore={model.hasMore}
					loadMoreError={model.loadMoreError}
					onRetry={() => void model.loadMore()}
					onLoadMore={() => void model.loadMore()}
				/>
			</List>
		);
	}

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Groups',
					headerSearchBarOptions: {
						placeholder: 'Search groups',
						hideWhenScrolling: false,
						onChangeText: (event) => model.setSearchText(event.nativeEvent.text),
						onCancelButtonPress: () => model.setSearchText('')
					}
				}}
			/>
			{model.canManage ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						icon="plus"
						separateBackground
						accessibilityLabel="Create Group"
						onPress={model.openCreate}
					/>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				{content}
				<ActionErrorAlert
					title="Couldn't Delete Group"
					message={model.actionErrorMessage}
					onDismiss={model.dismissActionError}
				/>
			</Host>
		</>
	);
}
