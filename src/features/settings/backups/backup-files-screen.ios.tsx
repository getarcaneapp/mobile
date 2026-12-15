import { Host } from '@/ui/host';
import {
	Button,
	ConfirmationDialog,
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
	listStyle
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { AppToolbar } from '@/ui/app-toolbar';

import { colors } from '@/theme/colors';
import { useAccentColor } from '@/theme/accent';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { PaginatedListFooter } from '@/ui/components/paginated-list';

import { useFilesParam } from './backup-routes';
import { ErrorRetryRows } from './backup-rows';
import { useBackupFiles } from './use-backup-files';

const backupEntryKey = (entry: { path: string }) => entry.path;

export function BackupFilesScreen() {
	const model = useBackupFiles(useFilesParam());
	const accent = useAccentColor();
	const { entries, busy, errorMessage } = model;
	const showsSelection = model.canRestore && !model.selectAll;

	return (
		<>
			<Stack.Screen
				options={{
					title: 'Backup Files',
					headerSearchBarOptions: {
						onChangeText: (event) => model.setSearch(event.nativeEvent.text),
						onCancelButtonPress: () => model.setSearch('')
					}
				}}
			/>
			{model.canRestore ? (
				<AppToolbar placement="right" tintColor={accent}>
					<Stack.Toolbar.Button
						disabled={model.restoreDisabled}
						onPress={() => model.setConfirm(true)}
					>
						Restore
					</Stack.Toolbar.Button>
				</AppToolbar>
			) : null}
			<Host style={{ flex: 1 }}>
				<ConfirmationDialog
					title={model.confirmTitle}
					titleVisibility="visible"
					isPresented={model.confirm}
					onIsPresentedChange={model.setConfirm}
				>
					<ConfirmationDialog.Trigger>
						<List modifiers={[listStyle('insetGrouped')]}>
							{busy && entries.length === 0 ? (
								<ArcaneLoadingViewSwiftUI label="Loading…" fillsWidth />
							) : null}
							<ErrorRetryRows message={errorMessage} onRetry={() => void model.load()} />
							<Section>
								<LabeledContent label="Folder">
									<Text>{model.folderTitle}</Text>
								</LabeledContent>
								{model.path !== '' ? (
									<Button onPress={model.openParent}>
										<Text modifiers={[foregroundStyle(colors.label)]}>Parent folder</Text>
									</Button>
								) : null}
								{model.canRestore && !model.legacyBrowser ? (
									<Toggle
										label="Restore all matching files"
										isOn={model.selectAll}
										onIsOnChange={model.setSelectAll}
									/>
								) : null}
							</Section>
							<Section>
								<List.ForEach data={entries} keyExtractor={backupEntryKey} estimatedItemSize={44}>
									{({ item: entry }) => (
										<HStack>
											{showsSelection ? (
												<Button
													onPress={() => model.toggleSelected(entry.path)}
													modifiers={[
														buttonStyle('borderless'),
														accessibilityLabel(`Select ${entry.name}`)
													]}
												>
													<Image
														systemName={
															model.selected.has(entry.path) ? 'checkmark.circle.fill' : 'circle'
														}
													/>
												</Button>
											) : null}
											{entry.isDirectory ? (
												<Button onPress={() => model.openFolder(entry.path)}>
													<Label systemImage="folder">
														<Text modifiers={[foregroundStyle(colors.label)]}>{entry.name}</Text>
													</Label>
												</Button>
											) : (
												<Label title={entry.name} systemImage="doc" />
											)}
										</HStack>
									)}
								</List.ForEach>
							</Section>
							{entries.length === 0 && !busy && errorMessage === undefined ? (
								<ContentUnavailableView
									title={model.search === '' ? 'No Files' : `No Results for “${model.search}”`}
									systemImage={model.search === '' ? 'folder' : 'magnifyingglass'}
									description={
										model.search === '' ? undefined : 'Check the spelling or try a new search.'
									}
								/>
							) : null}
							<PaginatedListFooter
								key={entries.length}
								hasMore={model.hasMore}
								loadMoreError={model.loadMoreError}
								onRetry={model.loadMore}
								onLoadMore={model.loadMore}
							/>
						</List>
					</ConfirmationDialog.Trigger>
					<ConfirmationDialog.Actions>
						<Button label={model.confirmAction} role="destructive" onPress={model.restore} />
					</ConfirmationDialog.Actions>
					<ConfirmationDialog.Message>
						<Text>{model.confirmMessage}</Text>
					</ConfirmationDialog.Message>
				</ConfirmationDialog>
			</Host>
		</>
	);
}
