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
	refreshable,
	shapes,
	tag,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';

import { formatFileBytes } from '@/core/networking/remote-data-limits';
import type { BackupEntry } from '@/sdk/models/volume/Backup';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DestructiveLabel } from '@/ui/components/labels';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { Image } from '@/ui/components/swiftui-image';
import { DisclosureChevron } from '@/ui/settings-row';

import { useVolumeBackups, type VolumeBackupsModel } from './use-volume-backups';
import { backupStorageTitle, capitalized, formattedVolumeDate } from './volume-model';

function NavigationRow({ title, onPress }: { title: string; onPress: () => void }) {
	return (
		<Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<Text>{title}</Text>
				<Spacer />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

function backupDetails(backup: BackupEntry) {
	const parts = [formatFileBytes(backup.size)];
	if (backup.status !== undefined) parts.push(capitalized(backup.status));
	if (backup.destination !== undefined) parts.push(backupStorageTitle(backup.destination));
	if (backup.s3DestinationName !== undefined) parts.push(backup.s3DestinationName);
	if (backup.remoteInstanceId) parts.push(backup.remoteInstanceId);
	return parts.join(' · ');
}

function BackupActions({ model, backup }: { model: VolumeBackupsModel; backup: BackupEntry }) {
	const usable = model.isUsable(backup);
	if (!usable && !model.canBackup) return null;
	return (
		<Menu
			label={<Image systemName="ellipsis.circle" />}
			modifiers={[
				accessibilityLabel(`Actions for backup from ${formattedVolumeDate(backup.createdAt)}`),
				disabled(model.busy)
			]}
		>
			{usable ? (
				<>
					<Button onPress={() => model.openFiles(backup)}>
						<Label title="Browse files" systemImage="folder" />
					</Button>
					<Button onPress={() => model.download(backup)}>
						<Label title="Download archive" systemImage="arrow.down.circle" />
					</Button>
				</>
			) : null}
			{usable && model.canBackup ? (
				<>
					<Menu
						label={<Label title="Upload to S3" systemImage="icloud.and.arrow.up" />}
						modifiers={[disabled(model.destinations.length === 0)]}
					>
						{model.destinations.map((destination) => (
							<Button
								key={destination.id}
								label={destination.name}
								onPress={() => model.upload(backup, destination.id)}
							/>
						))}
					</Menu>
					<Button role="destructive" onPress={() => model.requestRestore(backup)}>
						<DestructiveLabel text="Restore volume" systemImage="arrow.counterclockwise" />
					</Button>
				</>
			) : null}
			{model.canBackup ? (
				<Button role="destructive" onPress={() => model.requestDelete(backup)}>
					<DestructiveLabel text="Delete backup" />
				</Button>
			) : null}
		</Menu>
	);
}

function BackupRow({ model, backup }: { model: VolumeBackupsModel; backup: BackupEntry }) {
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
					{backupDetails(backup)}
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

export function VolumeBackupsScreen() {
	const { name = '', envID = '0' } = useLocalSearchParams<{ name?: string; envID?: string }>();
	const model = useVolumeBackups(envID, name);

	return (
		<>
			<Stack.Screen options={{ title: 'Backups', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
					{model.errorMessage !== undefined ? (
						<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
					) : null}
					{model.warnings.map((warning) => (
						<Text key={warning} modifiers={[foregroundStyle(systemColors.orange)]}>
							{warning}
						</Text>
					))}
					{model.canBackup ? (
						<>
							<Section>
								<Button
									label="Create backup"
									onPress={model.openCreate}
									modifiers={[disabled(model.busy)]}
								/>
								{model.showsPolicies ? (
									<NavigationRow title="Backup policies" onPress={model.openPolicies} />
								) : null}
								{model.canUpload ? (
									<Button
										label="Import and restore archive"
										onPress={model.pickImport}
										modifiers={[disabled(model.busy)]}
									/>
								) : null}
							</Section>
							{model.destinations.length > 0 ? (
								<Section
									header={<Text>Discover S3</Text>}
									footer={
										<Text>
											Import existing volume backups stored on the destination by this or other
											instances.
										</Text>
									}
								>
									<Picker
										label="Destination"
										modifiers={[tint(colors.secondaryLabel)]}
										selection={model.discoverID}
										onSelectionChange={(value: string) => model.setDiscoverID(value)}
									>
										<Text modifiers={[tag('')]}>Select</Text>
										{model.destinations.map((destination) => (
											<Text key={destination.id} modifiers={[tag(destination.id)]}>
												{destination.name}
											</Text>
										))}
									</Picker>
									<Button
										label="Discover backups"
										onPress={model.discover}
										modifiers={[
											disabled(model.discoverID === '' || model.isDiscovering || model.busy)
										]}
									/>
								</Section>
							) : null}
						</>
					) : null}
					{model.downloadFile ? (
						<Button
							label="Share downloaded backup"
							systemImage="square.and.arrow.up"
							onPress={model.shareDownload}
						/>
					) : null}
					{model.backups.length > 0 ? (
						<Section header={<Text>Backups</Text>}>
							<List.ForEach
								data={model.backups}
								keyExtractor={stableItemKey}
								estimatedItemSize={64}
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
					) : null}
					{model.busy ? (
						<HStack modifiers={[frame({ maxWidth: Infinity })]}>
							<ArcaneLoadingViewSwiftUI fillsWidth />
						</HStack>
					) : null}
				</List>
			</Host>
		</>
	);
}
