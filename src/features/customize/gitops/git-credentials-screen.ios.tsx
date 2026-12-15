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
import {
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	layoutPriority,
	lineLimit,
	listStyle,
	refreshable,
	shapes,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { SwarmListState } from '@/features/swarm/swarm-parts';
import type { GitCredential } from '@/sdk/models/gitOps/GitCredential';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { AppToolbar } from '@/ui/app-toolbar';
import { RowIcon } from '@/ui/components/row-icon';
import { DisclosureChevron } from '@/ui/settings-row';

import { gitCredentialSubtitle } from './git-credentials-logic';
import { useGitCredentials, type GitCredentialsModel } from './use-git-credentials';

const credentialKey = (credential: GitCredential) => credential.id;

function CredentialRow({
	model,
	credential
}: {
	model: GitCredentialsModel;
	credential: GitCredential;
}) {
	const row = (
		<Button
			onPress={() => model.openEdit(credential)}
			modifiers={[buttonStyle('plain'), disabled(!model.canUpdate)]}
		>
			<HStack spacing={12} modifiers={[contentShape(shapes.rectangle())]}>
				<RowIcon systemImage="key.fill" identity={credential.id} />
				<VStack alignment="leading" spacing={3} modifiers={[layoutPriority(1)]}>
					<Text modifiers={[font({ textStyle: 'body' }), lineLimit(1)]}>{credential.name}</Text>
					<Text
						modifiers={[
							font({ textStyle: 'subheadline' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
							lineLimit(1)
						]}
					>
						{credential.host}
					</Text>
					<Text
						modifiers={[
							font({ textStyle: 'caption' }),
							foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
							lineLimit(1)
						]}
					>
						{gitCredentialSubtitle(credential)}
					</Text>
				</VStack>
				<Spacer />
				{model.canUpdate ? <DisclosureChevron /> : null}
			</HStack>
		</Button>
	);
	if (!model.canDelete(credential)) return <VStack>{row}</VStack>;
	return (
		<SwipeActions>
			{row}
			<SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
				<Button
					label="Delete"
					systemImage="trash"
					onPress={() => model.requestDelete(credential)}
					modifiers={[tint(systemColors.red)]}
				/>
			</SwipeActions.Actions>
		</SwipeActions>
	);
}

export function GitCredentialsScreen() {
	const model = useGitCredentials();
	const accent = useAccentColor();
	const { credentials } = model;
	return (
		<>
			<Stack.Screen options={{ title: 'Credentials' }} />
			{model.canCreate ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						icon="plus"
						separateBackground
						accessibilityLabel="Add Credential"
						onPress={model.showCreate}
					/>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				<SwarmListState
					isLoading={model.loading}
					isEmpty={credentials.length === 0}
					errorMessage={
						model.unsupported ? 'This server does not support Git credentials.' : model.errorMessage
					}
					emptyTitle="No Git Credentials"
					emptySystemImage="key"
					retry={() => void model.reload()}
				>
					<List modifiers={[listStyle('insetGrouped'), refreshable(model.reload)]}>
						<Section>
							<List.ForEach data={credentials} keyExtractor={credentialKey} estimatedItemSize={72}>
								{({ item }) => <CredentialRow model={model} credential={item} />}
							</List.ForEach>
						</Section>
					</List>
				</SwarmListState>
			</Host>
		</>
	);
}
