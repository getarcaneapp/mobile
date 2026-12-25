import { Host } from '@/ui/host';
import {
	Button,
	HStack,
	List,
	Section,
	Spacer,
	SwipeActions,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	font,
	foregroundStyle,
	frame,
	listStyle,
	padding,
	refreshable,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';

import { GroupMemberSource, type GroupMember } from '@/sdk/models/group/Group';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { RowIcon } from '@/ui/components/row-icon';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { UnavailableView } from '@/ui/components/unavailable-view';

import { ActionErrorAlert } from '../shared/action-error-alert';

import { sourceCaption } from './rbac-scope';
import { memberDisplayName, useGroupMembers, type GroupMembersModel } from './use-group-members';

const secondary = { type: 'hierarchical', style: 'secondary' } as const;

function MemberRow({ member }: { member: GroupMember }) {
	const source = sourceCaption(member.source);
	return (
		<HStack spacing={12} modifiers={[padding({ vertical: 2 })]}>
			<RowIcon systemImage="person.fill" tint={systemColors.blue} />
			<VStack alignment="leading" spacing={3}>
				<Text modifiers={[font({ textStyle: 'body' })]}>{memberDisplayName(member)}</Text>
				{member.email !== undefined ? (
					<Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
						{member.email}
					</Text>
				) : null}
				{source !== undefined ? (
					<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>
						{source}
					</Text>
				) : null}
			</VStack>
			<Spacer />
			{GroupMemberSource.isManual(member.source) ? null : (
				<Image
					systemName="lock.fill"
					modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}
				/>
			)}
		</HStack>
	);
}

function MemberItem({ model, member }: { model: GroupMembersModel; member: GroupMember }) {
	if (!model.canRemove(member)) return <MemberRow member={member} />;
	return (
		<SwipeActions>
			<MemberRow member={member} />
			<SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
				<Button
					label="Remove"
					systemImage="trash"
					onPress={() => model.requestRemove(member)}
					modifiers={[tint(systemColors.red)]}
				/>
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

export function GroupMembersScreen() {
	const model = useGroupMembers();
	const accent = useAccentColor();
	const { members } = model;

	let content;
	if (model.isLoading && members.length === 0) {
		content = (
			<VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
				<ArcaneLoadingViewSwiftUI label="Loading members…" />
			</VStack>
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
			<List modifiers={[listStyle('insetGrouped'), refreshable(model.load)]}>
				<Section title={members.length === 1 ? '1 Member' : `${members.length} Members`}>
					<List.ForEach data={members} keyExtractor={stableItemKey} estimatedItemSize={64}>
						{({ item }) => <MemberItem model={model} member={item} />}
					</List.ForEach>
				</Section>
			</List>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Members', headerLargeTitleEnabled: false }} />
			{model.canManage ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						icon="plus"
						accessibilityLabel="Add Members"
						disabled={!model.canAdd}
						onPress={model.openAdd}
					/>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				{content}
				<ActionErrorAlert
					title="Couldn't Update Members"
					message={model.actionErrorMessage}
					onDismiss={model.dismissActionError}
				/>
			</Host>
		</>
	);
}
