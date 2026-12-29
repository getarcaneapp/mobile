import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { Host } from '@/ui/host';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import {
	Button,
	HStack,
	List,
	NavigationStack,
	Section,
	Spacer,
	Text,
	Toolbar,
	ToolbarItem,
	VStack,
	useNativeState
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	frame,
	listStyle,
	navigationBarTitleDisplayMode,
	navigationTitle,
	searchable,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import type { User } from '@/sdk/models/user/User';
import { useAccentColor } from '@/theme/accent';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { ToastHost } from '@/ui/toast';

import { displayUsername } from '../users/use-users-list';

import { useAddGroupMembers } from './use-add-group-members';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

type Candidate = { id: string; user: User; isMember: boolean; isSelected: boolean };

function CandidateRow({
	candidate,
	accent,
	onToggle
}: {
	candidate: Candidate;
	accent: string;
	onToggle: (user: User) => void;
}) {
	const { user } = candidate;
	return (
		<Button
			onPress={() => onToggle(user)}
			modifiers={[buttonStyle('plain'), disabled(candidate.isMember)]}
		>
			<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
				<VStack alignment="leading" spacing={2}>
					<Text>{displayUsername(user)}</Text>
					{user.email !== undefined ? (
						<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
							{user.email}
						</Text>
					) : null}
				</VStack>
				<Spacer />
				{candidate.isMember ? (
					<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
						Member
					</Text>
				) : candidate.isSelected ? (
					<Image systemName="checkmark" modifiers={[foregroundStyle(accent)]} />
				) : null}
			</HStack>
		</Button>
	);
}

export function AddGroupMembersScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const accent = useAccentColor();
	const model = useAddGroupMembers();
	const searchText = useNativeState('');
	const candidates: Candidate[] = model.users.map((user) => ({
		id: user.id,
		user,
		isMember: model.isMember(user),
		isSelected: model.isSelected(user)
	}));

	let content;
	if (model.isLoading && candidates.length === 0) {
		content = (
			<VStack
				modifiers={[
					frame({ maxWidth: Infinity, maxHeight: Infinity }),
					navigationTitle('Add Members'),
					navigationBarTitleDisplayMode('inline')
				]}
			>
				<ArcaneLoadingViewSwiftUI label="Loading users…" />
			</VStack>
		);
	} else {
		content = (
			<FormErrorLayout error={model.formError}>
				<List
					modifiers={[
						...sheetGlassModifiers(),
						listStyle('insetGrouped'),
						searchable(searchText, {
							placement: 'navigationBarDrawer',
							prompt: 'Search users',
							onChange: model.setSearchText
						}),
						navigationTitle('Add Members'),
						navigationBarTitleDisplayMode('inline')
					]}
				>
					<Section>
						<List.ForEach data={candidates} keyExtractor={stableItemKey} estimatedItemSize={56}>
							{({ item }) => (
								<CandidateRow candidate={item} accent={accent} onToggle={model.toggle} />
							)}
						</List.ForEach>
					</Section>
					<PaginatedListFooter
						hasMore={model.hasMore}
						loadMoreError={model.loadMoreError}
						onRetry={() => void model.loadMore()}
						onLoadMore={() => void model.loadMore()}
					/>
				</List>
			</FormErrorLayout>
		);
	}

	return (
		<View style={{ flex: 1 }}>
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						{content}
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								<Button
									label="Add"
									onPress={model.save}
									modifiers={[disabled(!model.canSave), ...toolbarSymbol]}
								/>
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
