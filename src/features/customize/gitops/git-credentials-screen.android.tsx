import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import { withCleanup } from '@/core/with-cleanup';
import { AndroidToolbar } from '@/features/containers/android-toolbar';
import { LongPressMenu, type RowMenuItem } from '@/features/containers/long-press-menu';
import { SwarmListState } from '@/features/swarm/swarm-parts';
import type { GitCredential } from '@/sdk/models/gitOps/GitCredential';
import { colors, systemColors } from '@/theme/colors';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { gitCredentialSubtitle } from './git-credentials-logic';
import { useGitCredentials, type GitCredentialsModel } from './use-git-credentials';

const rowStyle = {
	flexDirection: 'row' as const,
	alignItems: 'center' as const,
	gap: 16,
	paddingHorizontal: 16,
	paddingVertical: 10
};
const listContentStyle = { paddingTop: 12, paddingBottom: 32 };

function CredentialRow({
	model,
	credential
}: {
	model: GitCredentialsModel;
	credential: GitCredential;
}) {
	const items: RowMenuItem[] = [];
	if (model.canUpdate)
		items.push({ id: 'edit', title: 'Edit', onPress: () => model.openEdit(credential) });
	if (model.canDelete(credential))
		items.push({
			id: 'delete',
			title: 'Delete',
			destructive: true,
			onPress: () => model.requestDelete(credential)
		});
	return (
		<LongPressMenu
			title={credential.name}
			items={items}
			onPress={model.canUpdate ? () => model.openEdit(credential) : undefined}
			style={rowStyle}
		>
			<RowIcon systemImage="key.fill" />
			<View style={{ flex: 1, gap: 2 }}>
				<Text numberOfLines={1} style={[m3Type.bodyLarge, { color: colors.label }]}>
					{credential.name}
				</Text>
				<Text numberOfLines={1} style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
					{credential.host}
				</Text>
				<Text numberOfLines={1} style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{gitCredentialSubtitle(credential)}
				</Text>
			</View>
			{model.canUpdate ? (
				<Icon name="chevron.right" size={18} color={colors.tertiaryLabel} />
			) : null}
		</LongPressMenu>
	);
}

export function GitCredentialsScreen() {
	const model = useGitCredentials();
	const { credentials } = model;
	const [refreshing, setRefreshing] = useState(false);

	const onRefresh = async () => {
		setRefreshing(true);
		await withCleanup(
			() => model.reload(),
			() => setRefreshing(false)
		);
	};

	return (
		<>
			<Stack.Screen options={{ title: 'Credentials' }} />
			{model.canCreate ? (
				<AndroidToolbar
					items={[
						{
							kind: 'button',
							id: 'create',
							icon: 'plus',
							label: 'Add Credential',
							onPress: model.showCreate
						}
					]}
				/>
			) : null}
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
				<GroupedFlashList
					data={credentials.map((credential, index) => ({
						key: credential.id,
						type: 'credential',
						credential,
						grouped: groupPosition(index, credentials.length)
					}))}
					extraData={model}
					renderEntry={(entry) => <CredentialRow model={model} credential={entry.credential} />}
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={() => void onRefresh()}
							colors={[systemColors.blue]}
						/>
					}
					contentContainerStyle={listContentStyle}
				/>
			</SwarmListState>
		</>
	);
}
