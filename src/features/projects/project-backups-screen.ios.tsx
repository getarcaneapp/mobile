import type { BackupPickerProps } from './project-workspace';
import { Host } from '@/ui/host';
import {
	Button,
	HStack,
	Label,
	List,
	Menu,
	Picker,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	buttonStyle,
	contentShape,
	disabled,
	font,
	foregroundStyle,
	frame,
	listStyle,
	padding,
	pickerStyle,
	tag,
	refreshable,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';

import type { ProjectBackup } from '@/sdk/models/project/ProjectBackup';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DestructiveLabel } from '@/ui/components/labels';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { Image } from '@/ui/components/swiftui-image';
import { DisclosureChevron } from '@/ui/settings-row';

import { formattedVolumeDate } from '@/features/volumes/volume-model';

import { projectBackupVolumesSummary } from './project-backup-model';
import { useProjectBackups, type ProjectBackupsModel } from './use-project-backups';

function BackupActions({ model, backup }: { model: ProjectBackupsModel; backup: ProjectBackup }) {
	const usable = model.isUsable(backup);
	const canRestore = model.canRestore && usable;
	const canRestoreAsNew = model.canRestoreAsNew && usable && backup.files;
	const canDelete = model.canBackup && backup.status !== 'running';
	if (!canRestore && !canRestoreAsNew && !canDelete) return null;
	return (
		<Menu
			label={<Image systemName="ellipsis.circle" />}
			modifiers={[
				accessibilityLabel(`Actions for backup from ${formattedVolumeDate(backup.createdAt)}`)
			]}
		>
			{canRestore ? (
				<Button onPress={() => model.restore(backup)}>
					<Label title="Restore" systemImage="arrow.counterclockwise" />
				</Button>
			) : null}
			{canRestoreAsNew ? (
				<Button onPress={() => model.restoreAsNew(backup)}>
					<Label title="Restore as New Project" systemImage="doc.on.doc" />
				</Button>
			) : null}
			{canDelete ? (
				<Button role="destructive" onPress={() => model.requestDelete(backup)}>
					<DestructiveLabel text="Delete Backup" />
				</Button>
			) : null}
		</Menu>
	);
}

function BackupRow({ model, backup }: { model: ProjectBackupsModel; backup: ProjectBackup }) {
	return (
		<HStack alignment="firstTextBaseline" modifiers={[padding({ vertical: 4 })]}>
			<VStack alignment="leading" spacing={2}>
				<Text>{formattedVolumeDate(backup.createdAt)}</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{model.details(backup)}
				</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{projectBackupVolumesSummary(backup)}
				</Text>
				{backup.error !== undefined ? (
					<Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(systemColors.red)]}>
						{backup.error}
					</Text>
				) : null}
			</VStack>
			<Spacer />
			<BackupActions model={model} backup={backup} />
		</HStack>
	);
}

function SchedulesSection({ model }: { model: ProjectBackupsModel }) {
	if (!model.supportsPolicies) return null;
	return (
		<Section header={<Text>Schedules</Text>}>
			{model.policySummaries.length === 0 ? (
				<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
					No schedules
				</Text>
			) : (
				model.policySummaries.map((policy) => (
					<Text key={policy.id} modifiers={[font({ textStyle: 'callout' })]}>
						{policy.summary}
					</Text>
				))
			)}
			{model.canBackup ? (
				<Button onPress={model.openPolicies} modifiers={[buttonStyle('plain')]}>
					<HStack modifiers={[contentShape(shapes.rectangle())]}>
						<Text>Edit Schedules</Text>
						<Spacer />
						<DisclosureChevron />
					</HStack>
				</Button>
			) : null}
		</Section>
	);
}

export function ProjectBackupPicker({ title, selection, onSelect }: BackupPickerProps) {
	return (
		<Host matchContents={{ vertical: true }}>
			<Picker
				label="Backup type"
				selection={selection}
				onSelectionChange={onSelect}
				modifiers={[pickerStyle('segmented'), padding({ horizontal: 16, vertical: 8 })]}
			>
				<Text modifiers={[tag('snapshots')]}>Snapshots</Text>
				<Text modifiers={[tag('git')]}>{title}</Text>
			</Picker>
		</Host>
	);
}

export function ProjectBackupsScreen({ embedded = false }: { embedded?: boolean }) {
	const { id = '', envID = '0' } = useLocalSearchParams<{ id?: string; envID?: string }>();
	const model = useProjectBackups(envID, id);

	return (
		<>
			{!embedded ? (
				<Stack.Screen options={{ title: 'Backups', headerLargeTitleEnabled: false }} />
			) : null}
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
					{model.errorMessage !== undefined ? (
						<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
					) : null}
					{model.canBackup ? (
						<Section>
							<Button
								label="Back Up Now"
								systemImage="externaldrive.badge.timemachine"
								onPress={model.openCreate}
								modifiers={[disabled(!model.loaded)]}
							/>
						</Section>
					) : null}
					<SchedulesSection model={model} />
					{model.backups.length > 0 ? (
						<Section header={<Text>Backups</Text>}>
							<List.ForEach
								data={model.backups}
								keyExtractor={stableItemKey}
								estimatedItemSize={72}
							>
								{({ item }) => <BackupRow model={model} backup={item} />}
							</List.ForEach>
							<PaginatedListFooter
								hasMore={model.hasMore}
								loadMoreError={model.loadMoreError}
								onRetry={model.loadMore}
								onLoadMore={model.loadMore}
							/>
						</Section>
					) : model.loaded && model.errorMessage === undefined ? (
						<Section>
							<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
								No backups
							</Text>
						</Section>
					) : null}
					{model.busy && !model.loaded ? (
						<HStack modifiers={[frame({ maxWidth: Infinity })]}>
							<ArcaneLoadingViewSwiftUI fillsWidth />
						</HStack>
					) : null}
				</List>
			</Host>
		</>
	);
}
