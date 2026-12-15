import { MaterialSegmentedButtons } from '@/features/images/security/material-segmented';
import type { BackupPickerProps } from './project-workspace';
import { MenuView } from '@react-native-menu/menu';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import type { ProjectBackup } from '@/sdk/models/project/ProjectBackup';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialSectionHeader } from '@/ui/material/list';

import { M3Section, TextButtonRow } from '@/features/containers/android-material';
import { LinkItem, TextRow } from '@/features/volumes/android-rows';
import { formattedVolumeDate } from '@/features/volumes/volume-model';

import { projectBackupVolumesSummary } from './project-backup-model';
import { useProjectBackups, type ProjectBackupsModel } from './use-project-backups';

type BackupAction = 'restore' | 'restore-new' | 'delete';

function backupActions(model: ProjectBackupsModel, backup: ProjectBackup) {
	const usable = model.isUsable(backup);
	const actions: { id: BackupAction; title: string; destructive?: boolean }[] = [];
	if (model.canRestore && usable) actions.push({ id: 'restore', title: 'Restore' });
	if (model.canRestoreAsNew && usable && backup.files) {
		actions.push({ id: 'restore-new', title: 'Restore as New Project' });
	}
	if (model.canBackup && backup.status !== 'running') {
		actions.push({ id: 'delete', title: 'Delete Backup', destructive: true });
	}
	return actions;
}

function BackupRow({ model, backup }: { model: ProjectBackupsModel; backup: ProjectBackup }) {
	const actions = backupActions(model, backup);
	const date = formattedVolumeDate(backup.createdAt);
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				minHeight: 64,
				paddingLeft: 16,
				paddingRight: actions.length > 0 ? 4 : 16,
				paddingVertical: 10
			}}
		>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{date}</Text>
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{model.details(backup)}
				</Text>
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{projectBackupVolumesSummary(backup)}
				</Text>
				{backup.error !== undefined ? (
					<Text style={[m3Type.bodySmall, { color: systemColors.red }]}>{backup.error}</Text>
				) : null}
			</View>
			{actions.length > 0 ? (
				<MenuView
					actions={actions.map((action) => ({
						id: action.id,
						title: action.title,
						attributes: { destructive: action.destructive }
					}))}
					onPressAction={({ nativeEvent }) => {
						const action = nativeEvent.event as BackupAction;
						if (action === 'restore') model.restore(backup);
						else if (action === 'restore-new') model.restoreAsNew(backup);
						else model.requestDelete(backup);
					}}
				>
					<View
						accessible
						accessibilityRole="button"
						accessibilityLabel={`Actions for backup from ${date}`}
						style={{ padding: 12 }}
					>
						<Icon name="ellipsis.circle" size={22} color={m3.onSurfaceVariant} />
					</View>
				</MenuView>
			) : null}
		</View>
	);
}

function Header({ model }: { model: ProjectBackupsModel }) {
	return (
		<>
			{model.errorMessage !== undefined ? (
				<M3Section>
					<TextRow text={model.errorMessage} color={systemColors.red} />
				</M3Section>
			) : null}
			{model.canBackup ? (
				<M3Section>
					<TextButtonRow title="Back Up Now" onPress={model.openCreate} disabled={!model.loaded} />
				</M3Section>
			) : null}
			{model.supportsPolicies ? (
				<M3Section title="Schedules">
					{model.policySummaries.length === 0 ? (
						<TextRow text="No schedules" color={colors.secondaryLabel} />
					) : (
						model.policySummaries.map((policy) => <TextRow key={policy.id} text={policy.summary} />)
					)}
					{model.canBackup ? (
						<LinkItem title="Edit Schedules" onPress={model.openPolicies} />
					) : null}
				</M3Section>
			) : null}
			{model.backups.length > 0 ? (
				<MaterialSectionHeader title="Backups" />
			) : model.loaded && model.errorMessage === undefined ? (
				<M3Section>
					<TextRow text="No backups" color={colors.secondaryLabel} />
				</M3Section>
			) : null}
		</>
	);
}

export function ProjectBackupPicker({ title, selection, onSelect }: BackupPickerProps) {
	return (
		<MaterialSegmentedButtons
			style={{ marginHorizontal: 16, marginVertical: 8 }}
			options={[
				{ value: 'snapshots', title: 'Snapshots' },
				{ value: 'git', title }
			]}
			selection={selection}
			onSelect={onSelect}
		/>
	);
}

export function ProjectBackupsScreen({ embedded = false }: { embedded?: boolean }) {
	const { id = '', envID = '0' } = useLocalSearchParams<{ id?: string; envID?: string }>();
	const model = useProjectBackups(envID, id);
	const [refreshing, setRefreshing] = useState(false);
	const count = model.backups.length;

	return (
		<>
			{!embedded ? <Stack.Screen options={{ title: 'Backups' }} /> : null}
			<GroupedFlashList
				data={model.backups.map((backup, index) => ({
					key: backup.id,
					type: 'backup',
					backup,
					grouped: groupPosition(index, count)
				}))}
				extraData={model}
				renderEntry={(entry) => <BackupRow model={model} backup={entry.backup} />}
				onEndReached={model.hasMore ? model.loadMore : undefined}
				contentContainerStyle={{ paddingBottom: 32 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						onRefresh={() => {
							setRefreshing(true);
							void model.refresh().finally(() => setRefreshing(false));
						}}
					/>
				}
				header={<Header model={model} />}
				footer={
					<>
						<PaginatedListFooter
							hasMore={model.hasMore}
							loadMoreError={model.loadMoreError}
							onRetry={model.loadMore}
							onLoadMore={model.loadMore}
						/>
						{model.busy && !model.loaded ? (
							<View style={{ padding: 16, alignItems: 'center' }}>
								<ArcaneLoadingView />
							</View>
						) : null}
					</>
				}
			/>
		</>
	);
}
