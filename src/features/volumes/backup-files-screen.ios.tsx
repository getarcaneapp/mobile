import { Host } from '@/ui/host';
import {
	Button,
	ContentUnavailableView,
	HStack,
	Label,
	LabeledContent,
	List,
	Section,
	Text,
	Toggle
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityLabel,
	buttonStyle,
	foregroundStyle,
	frame,
	listStyle
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';

import type { BackupFileEntry } from '@/sdk/models/backup/BackupFileEntry';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { PaginatedListFooter } from '@/ui/components/paginated-list';
import { AppToolbar } from '@/ui/components/toolbar';

import { useBackupFiles, type BackupFilesModel } from './use-backup-files';

function entryKey(entry: BackupFileEntry) {
	return entry.path;
}

function BackupFileRow({
	model,
	entry,
	isSelected
}: {
	model: BackupFilesModel;
	entry: BackupFileEntry;
	isSelected: boolean;
}) {
	return (
		<HStack>
			{model.showsSelection ? (
				<Button
					onPress={() => model.toggleSelected(entry)}
					modifiers={[buttonStyle('borderless'), accessibilityLabel(`Select ${entry.name}`)]}
				>
					<Image systemName={isSelected ? 'checkmark.circle.fill' : 'circle'} />
				</Button>
			) : null}
			{entry.isDirectory ? (
				<Button onPress={() => model.openDirectory(entry)}>
					<Label systemImage="folder">
						<Text modifiers={[foregroundStyle(colors.label)]}>{entry.name}</Text>
					</Label>
				</Button>
			) : (
				<Label title={entry.name} systemImage="doc" />
			)}
		</HStack>
	);
}

export function BackupFilesScreen() {
	const {
		name = '',
		envID = '0',
		backupID = '',
		canRestore
	} = useLocalSearchParams<{
		name?: string;
		envID?: string;
		backupID?: string;
		canRestore?: string;
	}>();
	const model = useBackupFiles({
		backupID,
		environmentID: envID,
		volumeName: name,
		canRestore: canRestore === '1'
	});
	const selected = new Set(model.selected);

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Backup Files',
					headerLargeTitleEnabled: false,
					headerSearchBarOptions: {
						onChangeText: (event) => model.setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => model.setSearch('')
					}
				}}
			/>
			{model.canRestore ? (
				<AppToolbar>
					<Stack.Toolbar.Button disabled={!model.canSubmitRestore} onPress={model.requestRestore}>
						Restore
					</Stack.Toolbar.Button>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped')]}>
					{model.busy && model.entries.length === 0 ? (
						<HStack modifiers={[frame({ maxWidth: Infinity })]}>
							<ArcaneLoadingViewSwiftUI label="Loading…" fillsWidth />
						</HStack>
					) : null}
					{model.errorMessage !== undefined ? (
						<>
							<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
							<Button label="Retry" onPress={model.retry} />
						</>
					) : null}
					<Section>
						<LabeledContent label="Folder">
							<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
								{model.folderTitle}
							</Text>
						</LabeledContent>
						{model.path !== '' ? (
							<Button onPress={model.goToParent}>
								<Text modifiers={[foregroundStyle(colors.label)]}>Parent folder</Text>
							</Button>
						) : null}
						{model.showsToggle ? (
							<Toggle
								label="Restore all matching files"
								isOn={model.selectAll}
								onIsOnChange={model.setSelectAll}
							/>
						) : null}
					</Section>
					{model.entries.length > 0 ? (
						<Section>
							<List.ForEach data={model.entries} keyExtractor={entryKey} estimatedItemSize={44}>
								{({ item }) => (
									<BackupFileRow model={model} entry={item} isSelected={selected.has(item.path)} />
								)}
							</List.ForEach>
						</Section>
					) : null}
					{model.entries.length === 0 && !model.busy && model.errorMessage === undefined ? (
						<ContentUnavailableView
							title={model.search === '' ? 'No Files' : `No Results for “${model.search}”`}
							systemImage={model.search === '' ? 'folder' : 'magnifyingglass'}
							description={
								model.search === '' ? undefined : 'Check the spelling or try a new search.'
							}
						/>
					) : null}
					<PaginatedListFooter
						key={model.entries.length}
						hasMore={model.hasMore}
						loadMoreError={model.loadMoreError}
						onRetry={model.loadMore}
						onLoadMore={model.loadMore}
					/>
				</List>
			</Host>
		</>
	);
}
