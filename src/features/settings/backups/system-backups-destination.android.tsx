import { Stack } from 'expo-router';
import { RefreshControl, View } from 'react-native';
import { useState } from 'react';

import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { MaterialListItem, MaterialSectionHeader } from '@/ui/material/list';
import { Icon } from '@/ui/Icon';

import { AndroidToolbar, type AndroidToolbarItem } from '../shared/android-toolbar';
import { CenteredMessage } from '../shared/android-material';
import { useBackupNavigation } from './backup-routes';
import { AndroidErrorRetry } from './backup-android';
import { BackupStorageSection } from './backup-storage-section';
import { useBackupStorage } from './use-backup-storage';
import { backupEntryDate, backupEntrySummary, useSystemBackups } from './use-system-backups';

const listContentStyle = { paddingBottom: 32 };

export function SystemBackupsDestination() {
	const model = useSystemBackups();
	const storage = useBackupStorage(model.canRead && model.supported);
	const nav = useBackupNavigation();
	const [refreshing, setRefreshing] = useState(false);
	const { entries, busy, errorMessage, search } = model;

	const toolbarItems: AndroidToolbarItem[] = [];
	if (model.canRead && model.supported) {
		if (model.canManage) {
			toolbarItems.push({
				kind: 'button',
				id: 'create',
				icon: 'plus',
				label: 'Create Backup',
				onPress: nav.openCreate
			});
		}
		toolbarItems.push({
			kind: 'menu',
			id: 'options',
			icon: 'ellipsis.circle',
			label: 'Backup options',
			items: [
				...(model.canManage
					? [{ id: 'volumes', title: 'Back Up Volumes', onPress: nav.openVolumeRun }]
					: []),
				{ id: 'settings', title: 'Backup Settings', onPress: nav.openSettings }
			]
		});
	}

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Backups',
					headerSearchBarOptions: model.canRead
						? {
								onChangeText: (event) => model.setSearch(event.nativeEvent.text),
								onClose: () => model.setSearch('')
							}
						: undefined
				}}
			/>
			{toolbarItems.length > 0 ? <AndroidToolbar items={toolbarItems} /> : null}
			{!model.canRead ? (
				<CenteredMessage icon="lock" title="Administrator Access Required" message="" />
			) : (
				<GroupedFlashList
					data={entries.map((entry, index) => ({
						key: entry.id,
						type: 'entry',
						entry,
						grouped: groupPosition(index, entries.length)
					}))}
					renderEntry={({ entry }) => (
						<MaterialListItem
							headline={entry.resourceName}
							supporting={`${backupEntryDate(entry)}\n${backupEntrySummary(entry)}`}
							icon="externaldrive.badge.timemachine"
							trailing={<Icon name="chevron.right" size={20} color={colors.secondaryLabel} />}
							onPress={() => nav.openDetail(entry)}
						/>
					)}
					header={
						<View>
							<AndroidErrorRetry message={errorMessage} onRetry={() => void model.load()} />
							<BackupStorageSection model={storage} />
							<MaterialSectionHeader title="History" />
						</View>
					}
					footer={
						<View>
							<PaginatedListFooter
								key={entries.length}
								hasMore={model.hasMore}
								loadMoreError={model.loadMoreError}
								onRetry={model.loadMore}
								onLoadMore={model.loadMore}
							/>
							{busy && entries.length === 0 ? (
								<View style={{ padding: 24, alignItems: 'center' }}>
									<ArcaneLoadingView label="Loading…" />
								</View>
							) : null}
							{entries.length === 0 && !busy && errorMessage === undefined ? (
								<CenteredMessage
									icon="externaldrive.badge.timemachine"
									title={search === '' ? 'No Backups' : 'No Matching Backups'}
									message={
										search === '' ? 'Create a backup using the toolbar.' : 'Try a different search.'
									}
								/>
							) : null}
						</View>
					}
					refreshControl={
						<RefreshControl
							refreshing={refreshing}
							onRefresh={() => {
								setRefreshing(true);
								void Promise.all([model.refresh(), storage.load()]).finally(() =>
									setRefreshing(false)
								);
							}}
						/>
					}
					onEndReached={
						model.hasMore && model.loadMoreError === undefined ? model.loadMore : undefined
					}
					contentContainerStyle={listContentStyle}
				/>
			)}
		</>
	);
}
