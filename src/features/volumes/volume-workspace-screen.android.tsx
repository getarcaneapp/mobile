import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';

import type { ProjectFile } from '@/sdk/models/project/ProjectFiles';
import type { VolumeWorkspaceOperation } from '@/sdk/models/volume/VolumeWorkspace';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { groupPosition, GroupedFlashList } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';

import { M3Section, M3TextField, TextButtonRow } from '@/features/containers/android-material';
import { AndroidToolbar, type AndroidToolbarItem } from '@/features/containers/android-toolbar';
import { LongPressMenu, type RowMenuItem } from '@/features/containers/long-press-menu';

import { IconRow, TextRow } from './android-rows';
import {
	useVolumeWorkspace,
	useWorkspaceAction,
	type VolumeWorkspaceModel
} from './use-volume-workspace';

function WorkspaceRow({ model, file }: { model: VolumeWorkspaceModel; file: ProjectFile }) {
	const items: RowMenuItem[] = [];
	if (model.canRenameOrMove(file)) {
		items.push({ id: 'rename', title: 'Rename', onPress: () => model.openAction('rename', file) });
		items.push({ id: 'move', title: 'Move', onPress: () => model.openAction('move', file) });
	}
	if (model.canDelete)
		items.push({
			id: 'delete',
			title: 'Delete',
			destructive: true,
			onPress: () => model.requestDelete(file)
		});
	return (
		<LongPressMenu
			items={items}
			title={file.name}
			onPress={() => model.open(file)}
			style={{ flexDirection: 'row', alignItems: 'center' }}
		>
			<View style={{ flex: 1 }} pointerEvents="none">
				<IconRow title={file.name} icon={file.isDirectory ? 'folder' : 'doc.text'} />
			</View>
		</LongPressMenu>
	);
}

type WorkspaceEntry = (
	| { key: string; type: 'message'; text: string; color?: string }
	| { key: string; type: 'parent' }
	| { key: string; type: 'file'; file: ProjectFile }
	| { key: string; type: 'loading' }
) & { grouped?: { isFirst: boolean; isLast: boolean } };

function workspaceEntries(model: VolumeWorkspaceModel): WorkspaceEntry[] {
	const { state } = model;
	const rows: WorkspaceEntry[] = [];
	if (state.unsupported)
		rows.push({
			key: 'unsupported',
			type: 'message',
			text: 'This server does not support volume workspaces. Use the file browser to inspect this volume.'
		});
	if (state.errorMessage !== undefined)
		rows.push({ key: 'error', type: 'message', text: state.errorMessage, color: systemColors.red });
	if (state.workspace?.fileTreeTruncated)
		rows.push({
			key: 'truncated',
			type: 'message',
			text: 'The server returned a partial file tree.',
			color: systemColors.orange
		});
	if (model.directory !== '') rows.push({ key: 'parent', type: 'parent' });
	for (const file of model.entries)
		rows.push({ key: `file:${file.relativePath}`, type: 'file', file });
	if (model.folderLoading) rows.push({ key: 'loading', type: 'loading' });
	else if (model.showsEmpty)
		rows.push({
			key: 'empty',
			type: 'message',
			text: 'Empty folder',
			color: colors.secondaryLabel as string
		});
	return rows.map((row, index) => ({ ...row, grouped: groupPosition(index, rows.length) }));
}

function WorkspaceEntryRow({
	model,
	entry
}: {
	model: VolumeWorkspaceModel;
	entry: WorkspaceEntry;
}) {
	switch (entry.type) {
		case 'message':
			return <TextRow text={entry.text} color={entry.color} />;
		case 'parent':
			return (
				<IconRow
					title="Parent folder"
					icon="arrow.up"
					iconColor={m3.primary}
					onPress={model.goToParent}
				/>
			);
		case 'file':
			return <WorkspaceRow model={model} file={entry.file} />;
		case 'loading':
			return (
				<View style={{ padding: 16, alignItems: 'center' }}>
					<ArcaneLoadingView />
				</View>
			);
	}
}

export function VolumeWorkspaceScreen() {
	const { name = '', envID = '0' } = useLocalSearchParams<{ name?: string; envID?: string }>();
	const model = useVolumeWorkspace(envID, name);
	const { state } = model;
	const [refreshing, setRefreshing] = useState(false);
	const entries = workspaceEntries(model);

	const toolbar: AndroidToolbarItem[] = model.showsAddMenu
		? [
				{
					kind: 'menu',
					id: 'add',
					icon: 'plus',
					label: 'Add',
					disabled: state.loading,
					items: [
						{ id: 'file', title: 'New file', onPress: () => model.openAction('create_file') },
						{ id: 'folder', title: 'New folder', onPress: () => model.openAction('create_folder') },
						{ id: 'upload', title: 'Upload files', onPress: model.uploadFiles }
					]
				}
			]
		: [];

	return (
		<>
			<Stack.Screen options={{ title: model.title }} />
			<AndroidToolbar items={toolbar} />
			<GroupedFlashList
				data={entries}
				extraData={model}
				renderEntry={(entry) => <WorkspaceEntryRow model={model} entry={entry} />}
				contentContainerStyle={{ paddingBottom: 32 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						onRefresh={() => {
							setRefreshing(true);
							void model.load().finally(() => setRefreshing(false));
						}}
					/>
				}
			/>
		</>
	);
}

export function VolumeWorkspaceActionScreen() {
	const params = useLocalSearchParams<{
		name?: string;
		envID?: string;
		action?: string;
		relativePath?: string;
		directory?: string;
	}>();
	const model = useWorkspaceAction({
		environmentID: params.envID ?? '0',
		volumeName: params.name ?? '',
		action: (params.action ?? 'create_file') as VolumeWorkspaceOperation,
		relativePath: params.relativePath,
		directory: params.directory ?? ''
	});
	return (
		<>
			<Stack.Screen options={{ title: model.title }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'apply',
						icon: 'checkmark',
						label: 'Apply',
						disabled: !model.canApply,
						onPress: model.apply
					}
				]}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				keyboardShouldPersistTaps="handled"
			>
				<M3Section footer={model.isMove ? 'Enter a path relative to the volume root.' : undefined}>
					<M3TextField
						label={model.placeholder}
						value={model.input}
						onChangeText={model.setInput}
					/>
				</M3Section>
				{model.errorMessage !== undefined ? (
					<M3Section>
						<TextRow text={model.errorMessage} color={systemColors.red} />
						<TextButtonRow title="Refresh server files" onPress={model.refresh} />
					</M3Section>
				) : null}
			</ScrollView>
		</>
	);
}
