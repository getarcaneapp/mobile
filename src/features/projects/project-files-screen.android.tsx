import { Stack, useFocusEffect } from 'expo-router';
import {
	useCallback,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode
} from 'react';
import {
	ActivityIndicator,
	BackHandler,
	Pressable,
	RefreshControl,
	Text,
	View
} from 'react-native';

import { colors, systemColors, withOpacity } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import {
	CodeEditor,
	type CodeEditorJumpTarget,
	type CodeEditorLanguage
} from '@/ui/components/code-editor';
import { DeleteConfirmationHost } from '@/ui/components/delete-confirmation';
import {
	GroupedFlashList,
	groupPosition,
	type GroupedListEntry
} from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { isMarkdownPath } from '@/ui/components/markdown-document';
import { Icon } from '@/ui/Icon';

import { CenteredMessage, M3Section } from '@/features/containers/android-material';
import {
	AndroidToolbar,
	type AndroidMenuItem,
	type AndroidToolbarItem
} from '@/features/containers/android-toolbar';
import { LongPressMenu, type RowMenuItem } from '@/features/containers/long-press-menu';

import {
	encodeComposeDestination,
	type ComposeDestination
} from '@/features/compose/compose-destinations';
import {
	ComposeDestinationScreen,
	ComposeNavigationContext,
	type ComposeNavigation
} from '@/features/compose/compose-screens-android';
import {
	requestComposeJump,
	useComposeSessionHost,
	type ComposeMenuAction
} from '@/features/compose/compose-session';

import { MarkdownFileView } from './markdown-file-view';
import { ProjectFileBrowserRow } from './project-file-row';
import { useProjectNavigation } from './project-routes';
import {
	decodeDestination,
	encodeDestination,
	isProtectedEntry,
	ProjectFileWorkspaceHelpers,
	nextNavigationPath,
	pathShowing,
	type ManagedProjectFileEntry,
	type ProjectFilesDestination
} from './project-files-model';
import {
	destinationFolderPath,
	destinationTitle,
	projectFilesConfirmationHost,
	useProjectFilesWorkspace,
	useProjectWorkspaceFolder,
	type ProjectFilesWorkspaceModel
} from './use-project-files-workspace';
import { ToastHost } from '@/ui/toast';

type Model = ProjectFilesWorkspaceModel;

function DraftRestoreBanner({
	label,
	onRestore,
	onDiscard
}: {
	label: string;
	onRestore: () => void;
	onDiscard: () => void;
}) {
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				paddingHorizontal: 12,
				paddingVertical: 10,
				backgroundColor: withOpacity(systemColors.orange, 0.12)
			}}
		>
			<Icon name="clock.arrow.circlepath" size={16} color={systemColors.orange} />
			<Text style={[m3Type.bodySmall, { color: colors.label, flex: 1 }]}>{label}</Text>
			<Pressable
				onPress={onRestore}
				accessibilityRole="button"
				android_ripple={{ color: m3.primaryContainer, borderless: true }}
				style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
			>
				<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Restore</Text>
			</Pressable>
			<Pressable
				onPress={onDiscard}
				accessibilityRole="button"
				android_ripple={{ color: withOpacity(systemColors.red, 0.2), borderless: true }}
				style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
			>
				<Text style={[m3Type.labelMedium, { color: systemColors.red }]}>Discard</Text>
			</Pressable>
		</View>
	);
}

function TextFileEditor({
	text,
	onChangeText,
	language,
	readOnly,
	readOnlyMessage,
	isLoading,
	errorMessage,
	onRetry,
	onGoToError,
	jumpTo,
	draftBanner
}: {
	text: string;
	onChangeText: (text: string) => void;
	language: CodeEditorLanguage;
	readOnly: boolean;
	readOnlyMessage?: string;
	isLoading: boolean;
	errorMessage?: string;
	onRetry?: () => void;
	onGoToError?: () => void;
	jumpTo?: CodeEditorJumpTarget;
	draftBanner?: ReactNode;
}) {
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
			{draftBanner}
			{errorMessage !== undefined ? (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 8,
						padding: 10,
						backgroundColor: withOpacity(systemColors.red, 0.1)
					}}
				>
					<Icon name="exclamationmark.triangle.fill" size={16} color={systemColors.red} />
					<Text style={[m3Type.bodySmall, { color: systemColors.red, flex: 1 }]}>
						{errorMessage}
					</Text>
					{onGoToError ? (
						<Pressable
							onPress={onGoToError}
							accessibilityRole="button"
							android_ripple={{ color: m3.primaryContainer, borderless: true }}
							style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
						>
							<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Go to Error</Text>
						</Pressable>
					) : null}
					{onRetry ? (
						<Pressable
							onPress={onRetry}
							accessibilityRole="button"
							android_ripple={{ color: m3.primaryContainer, borderless: true }}
							style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
						>
							<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Retry</Text>
						</Pressable>
					) : null}
				</View>
			) : readOnly && readOnlyMessage !== undefined ? (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 8,
						padding: 10,
						backgroundColor: colors.secondarySystemBackground
					}}
				>
					<Icon name="lock" size={14} color={colors.secondaryLabel} />
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel, flex: 1 }]}>
						{readOnlyMessage}
					</Text>
				</View>
			) : null}
			<View style={{ flex: 1 }}>
				<CodeEditor
					text={text}
					onChangeText={onChangeText}
					language={language}
					readOnly={readOnly}
					jumpTo={jumpTo}
				/>
				{isLoading ? (
					<View
						style={{
							position: 'absolute',
							right: 16,
							bottom: 16,
							padding: 16,
							borderRadius: 12,
							backgroundColor: colors.secondarySystemBackground
						}}
					>
						<ArcaneLoadingView label="Loading file..." />
					</View>
				) : null}
			</View>
		</View>
	);
}

function projectFileActions(model: Model, folderPath: string): ComposeMenuAction[] {
	const actions: ComposeMenuAction[] = [];
	if (model.canEditEnv && model.canDeploy && model.hasChanges) {
		actions.push({
			id: 'review-deploy',
			title: 'Save and Deploy…',
			systemImage: 'play',
			disabled: model.isSaving,
			onPress: model.reviewAndDeploy
		});
	}
	if (model.previewEnabled && model.canDeploy) {
		actions.push({
			id: 'deploy-saved',
			title: 'Deploy Saved Project',
			systemImage: 'play',
			disabled: !model.canWrite || model.hasChanges || model.isSaving,
			onPress: model.deploySaved
		});
	}
	if (model.advanced)
		actions.push(
			{
				id: 'new-file',
				title: 'New File',
				systemImage: 'doc.badge.plus',
				disabled: !model.canEdit,
				dividerBefore: actions.length > 0,
				onPress: () => model.newFile(folderPath)
			},
			{
				id: 'new-folder',
				title: 'New Folder',
				systemImage: 'folder.badge.plus',
				disabled: !model.canEdit,
				onPress: () => model.newFolder(folderPath)
			}
		);
	actions.push({
		id: 'reload',
		title: 'Reload',
		systemImage: 'arrow.clockwise',
		dividerBefore: actions.length > 0,
		onPress: model.reload
	});
	return actions;
}

function EditorNotice({
	model,
	readOnlyReason,
	draftBanner,
	onGoToError
}: {
	model: Model;
	readOnlyReason?: string;
	draftBanner?: ReactNode;
	onGoToError?: () => void;
}) {
	return (
		<>
			{draftBanner}
			{model.errorMessage !== undefined ? (
				<View
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 8,
						paddingHorizontal: 12,
						paddingVertical: 10,
						backgroundColor: withOpacity(systemColors.red, 0.1)
					}}
				>
					<Icon name="exclamationmark.triangle.fill" size={16} color={systemColors.red} />
					<Text style={[m3Type.bodySmall, { color: systemColors.red, flex: 1 }]}>
						{model.errorMessage}
					</Text>
					{onGoToError ? (
						<Pressable
							onPress={onGoToError}
							accessibilityRole="button"
							android_ripple={{ color: m3.primaryContainer, borderless: true }}
							style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
						>
							<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Go to Error</Text>
						</Pressable>
					) : null}
					{model.retryLoad ? (
						<Pressable
							onPress={model.retryLoad}
							accessibilityRole="button"
							android_ripple={{ color: m3.primaryContainer, borderless: true }}
							style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
						>
							<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Retry</Text>
						</Pressable>
					) : null}
				</View>
			) : readOnlyReason !== undefined ? (
				<Text
					style={[
						m3Type.bodySmall,
						{ color: colors.secondaryLabel, paddingHorizontal: 16, paddingVertical: 6 }
					]}
				>
					{readOnlyReason}
				</Text>
			) : null}
			{!model.sessionIsCurrent ? (
				<Text style={[m3Type.bodySmall, { color: colors.label, padding: 16 }]}>
					Connection changed. Reopen this editor to save.
				</Text>
			) : null}
		</>
	);
}

function dispatchingMenuActions(
	actions: ComposeMenuAction[],
	dispatch: (id: string) => void
): ComposeMenuAction[] {
	return actions.map((action) => ({ ...action, onPress: () => dispatch(action.id) }));
}

function NativeEditor({
	model,
	session,
	screen,
	title,
	text,
	setText,
	readOnly,
	readOnlyReason,
	folderPath,
	navigation,
	jumpTo,
	draftBanner,
	onGoToError
}: {
	model: Model;
	session: string;
	screen: 'editor' | 'envEditor';
	title: string;
	text: string;
	setText: (text: string) => void;
	readOnly: boolean;
	readOnlyReason?: string;
	folderPath: string;
	navigation: ComposeNavigation;
	jumpTo?: CodeEditorJumpTarget;
	draftBanner?: ReactNode;
	onGoToError?: () => void;
}) {
	const actions = projectFileActions(model, folderPath);
	if (setText === model.setComposeContent && model.openHistory)
		actions.unshift({
			id: 'history',
			title: 'Compose History',
			systemImage: 'clock.arrow.circlepath',
			onPress: model.openHistory
		});
	const latest = useRef(actions);
	useLayoutEffect(() => {
		latest.current = actions;
	});
	const [dispatch] = useState(
		() => (id: string) => latest.current.find((candidate) => candidate.id === id)?.onPress()
	);
	const signature = JSON.stringify(actions.map((action) => [action.id, action.disabled ?? false]));
	const [menu, setMenu] = useState(() => ({
		signature,
		actions: dispatchingMenuActions(actions, dispatch)
	}));
	let menuActions = menu.actions;
	if (menu.signature !== signature) {
		menuActions = dispatchingMenuActions(actions, dispatch);
		setMenu({ signature, actions: menuActions });
	}
	const lastJumpTokenRef = useRef<number | undefined>(undefined);
	useComposeSessionHost(session, text, setText, menuActions);
	useEffect(() => {
		if (!jumpTo || jumpTo.token === lastJumpTokenRef.current) return;
		lastJumpTokenRef.current = jumpTo.token;
		requestComposeJump(session, jumpTo.line, jumpTo.column);
	}, [jumpTo, session]);
	const destination: ComposeDestination = { screen, binding: { session }, readOnly, title };
	return (
		<View style={{ flex: 1 }}>
			<EditorNotice
				model={model}
				readOnlyReason={readOnlyReason}
				draftBanner={draftBanner}
				onGoToError={onGoToError}
			/>
			<ComposeNavigationContext.Provider value={navigation}>
				<ComposeDestinationScreen destination={destination} />
			</ComposeNavigationContext.Provider>
		</View>
	);
}

function nativeManagedScreen(model: Model, path: string): 'editor' | 'envEditor' | undefined {
	if (!model.previewEnabled || model.managedFileContent(path) === undefined) return undefined;
	if (model.composeRelatedPaths.has(path)) return 'editor';
	if (ProjectFileWorkspaceHelpers.basename(path).startsWith('.env')) return 'envEditor';
	return undefined;
}

function ManagedFileEditor({
	model,
	path,
	navigation,
	onGoToError
}: {
	model: Model;
	path: string;
	navigation?: ComposeNavigation;
	onGoToError?: () => void;
}) {
	const entry = model.entryFor(path);
	const loadContent = useEffectEvent((target: string) => {
		void model.loadManagedFileContent(target);
	});
	const needsLoad = model.managedFileNeedsLoad(path);
	useEffect(() => {
		if (needsLoad) loadContent(path);
	}, [path, needsLoad]);
	if (entry?.isDirectory) return <CenteredMessage icon="folder" title="Folder" message={path} />;
	const content = model.managedFileContent(path);
	const jumpTo =
		model.editorJump?.target.kind === 'managedFile' && model.editorJump.target.path === path
			? model.editorJump.jump
			: undefined;
	const draftBanner = model.hasPendingManagedDraft(path) ? (
		<DraftRestoreBanner
			label="Saved draft available"
			onRestore={() => model.restoreManagedFileDraft(path)}
			onDiscard={() => model.discardManagedFileDraft(path)}
		/>
	) : undefined;
	const loadError = model.managedFileLoadError(path);
	const validationIssue =
		model.validationError?.target.kind === 'managedFile' &&
		model.validationError.target.path === path
			? model.validationError
			: undefined;
	const nativeScreen = nativeManagedScreen(model, path);
	if (nativeScreen && content !== undefined && navigation) {
		return (
			<NativeEditor
				model={model}
				session={`project-file:${model.projectID}:${path}`}
				screen={nativeScreen}
				title={ProjectFileWorkspaceHelpers.basename(path)}
				text={content}
				setText={(text) => model.setManagedFileContent(path, text)}
				readOnly={model.isEntryReadOnly(path)}
				readOnlyReason={model.readOnlyReason}
				folderPath={ProjectFileWorkspaceHelpers.parentPath(path)}
				navigation={navigation}
				jumpTo={jumpTo}
				draftBanner={draftBanner}
				onGoToError={onGoToError}
			/>
		);
	}
	const editor = (onEdited?: () => void) => (
		<TextFileEditor
			text={model.managedFileContent(path) ?? ''}
			onChangeText={(text) => {
				onEdited?.();
				model.setManagedFileContent(path, text);
			}}
			language={ProjectFileWorkspaceHelpers.language(path)}
			readOnly={model.isEntryReadOnly(path)}
			readOnlyMessage={model.readOnlyReason}
			isLoading={model.managedFileIsLoading(path)}
			errorMessage={loadError ?? validationIssue?.message}
			onRetry={loadError ? () => void model.loadManagedFileContent(path, true) : undefined}
			onGoToError={!loadError && validationIssue?.line !== undefined ? onGoToError : undefined}
			jumpTo={jumpTo}
			draftBanner={draftBanner}
		/>
	);
	if (isMarkdownPath(path)) {
		return (
			<MarkdownFileView
				key={path}
				text={model.managedFileContent(path) ?? ''}
				isLoading={model.managedFileIsLoading(path)}
				errorMessage={model.managedFileLoadError(path)}
			>
				{editor}
			</MarkdownFileView>
		);
	}
	return editor();
}

function entryMenu(model: Model, entry: ManagedProjectFileEntry): RowMenuItem[] {
	if (!model.canEdit || isProtectedEntry(entry))
		return [{ id: 'readonly', title: 'Read Only', disabled: true, onPress: () => {} }];
	const items: RowMenuItem[] = [];
	if (entry.isDirectory) {
		items.push(
			{ id: 'new-file', title: 'New File', onPress: () => model.newFile(entry.relativePath) },
			{ id: 'new-folder', title: 'New Folder', onPress: () => model.newFolder(entry.relativePath) }
		);
	}
	items.push(
		{ id: 'rename', title: 'Rename', onPress: () => model.rename(entry) },
		{ id: 'move', title: 'Move', onPress: () => model.move(entry) },
		{ id: 'delete', title: 'Delete', destructive: true, onPress: () => model.requestDelete(entry) }
	);
	return items;
}

type BrowserEntry = GroupedListEntry &
	(
		| { type: 'compose' }
		| { type: 'env' }
		| { type: 'empty' }
		| { type: 'file'; entry: ManagedProjectFileEntry }
	);

const browserRowStyle = {
	paddingHorizontal: 16,
	paddingVertical: 12,
	minHeight: 56,
	justifyContent: 'center' as const
};

function browserEntries(model: Model, folderPath: string): BrowserEntry[] {
	const children = model.childEntries(folderPath);
	const rows: (
		| { key: string; type: 'compose' }
		| { key: string; type: 'env' }
		| { key: string; type: 'empty' }
		| { key: string; type: 'file'; entry: ManagedProjectFileEntry }
	)[] = [];
	if (folderPath === '') {
		rows.push({ key: 'compose', type: 'compose' }, { key: 'env', type: 'env' });
	} else if (
		children.length === 0 &&
		model.folderReady(folderPath) &&
		!model.folderLoading(folderPath) &&
		model.filesError === undefined
	) {
		rows.push({ key: 'empty', type: 'empty' });
	}
	for (const entry of children) rows.push({ key: `file:${entry.id}`, type: 'file', entry });
	return rows.map((row, index) => ({ ...row, grouped: groupPosition(index, rows.length) }));
}

function BrowserEntryRow({
	model,
	row,
	push
}: {
	model: Model;
	row: BrowserEntry;
	push: (d: ProjectFilesDestination) => void;
}) {
	switch (row.type) {
		case 'compose':
			return (
				<LongPressMenu items={[]} onPress={() => push({ kind: 'compose' })} style={browserRowStyle}>
					<ProjectFileBrowserRow
						name={model.composeFileName}
						systemImage="doc.text"
						isDirectory={false}
						hasChanges={model.composeChanged}
					/>
				</LongPressMenu>
			);
		case 'env':
			return (
				<LongPressMenu items={[]} onPress={() => push({ kind: 'env' })} style={browserRowStyle}>
					<ProjectFileBrowserRow
						name=".env"
						systemImage="key.horizontal"
						isDirectory={false}
						hasChanges={model.envChanged}
					/>
				</LongPressMenu>
			);
		case 'empty':
			return (
				<View style={{ alignItems: 'center', gap: 12, paddingVertical: 36, paddingHorizontal: 16 }}>
					<Icon name="folder" size={40} color={colors.secondaryLabel} />
					<Text style={[m3Type.titleMedium, { color: colors.label }]}>Empty Folder</Text>
					<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel, textAlign: 'center' }]}>
						{model.emptyStateMessage}
					</Text>
				</View>
			);
		case 'file': {
			const entry = row.entry;
			return (
				<LongPressMenu
					items={entryMenu(model, entry)}
					title={entry.name}
					onPress={() =>
						push(
							entry.isDirectory
								? { kind: 'folder', path: entry.relativePath }
								: { kind: 'managedFile', path: entry.relativePath }
						)
					}
					style={browserRowStyle}
				>
					<ProjectFileBrowserRow
						name={entry.name}
						detail={model.browserRowDetail(entry)}
						systemImage={entry.isDirectory ? 'folder.fill' : 'doc.text'}
						isDirectory={entry.isDirectory}
						isProtected={isProtectedEntry(entry)}
						hasChanges={entry.pending || model.fileHasUnsavedContent(entry.relativePath)}
						isLoading={model.managedFileIsLoading(entry.relativePath)}
					/>
				</LongPressMenu>
			);
		}
	}
}

function FilesStatus({
	model,
	folderPath,
	isEmpty
}: {
	model: Model;
	folderPath: string;
	isEmpty: boolean;
}) {
	if (model.filesError !== undefined) {
		return (
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 8,
					paddingHorizontal: 32,
					paddingTop: 12
				}}
			>
				<Icon name="exclamationmark.triangle" size={14} color={systemColors.red} />
				<Text style={[m3Type.bodySmall, { color: systemColors.red, flex: 1 }]}>
					{model.filesError}
				</Text>
				<Pressable
					onPress={model.retryFiles}
					disabled={model.filesLoading}
					accessibilityRole="button"
					android_ripple={{ color: m3.primaryContainer, borderless: true }}
					style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
				>
					<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Retry</Text>
				</Pressable>
			</View>
		);
	}
	if (model.folderLoading(folderPath) && isEmpty) {
		return (
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 12,
					paddingHorizontal: 32,
					paddingTop: 16
				}}
			>
				<ActivityIndicator size="small" color={m3.primary} />
				<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>Loading files...</Text>
			</View>
		);
	}
	if (model.filesTruncated) {
		return (
			<View
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 8,
					paddingHorizontal: 32,
					paddingTop: 12
				}}
			>
				<Icon name="info.circle" size={14} color={colors.secondaryLabel} />
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel, flex: 1 }]}>
					Some files aren't shown.
				</Text>
			</View>
		);
	}
	return null;
}

function FilesBrowser({
	model,
	folderPath,
	push,
	onGoToError
}: {
	model: Model;
	folderPath: string;
	push: (d: ProjectFilesDestination) => void;
	onGoToError?: () => void;
}) {
	const [refreshing, setRefreshing] = useState(false);
	useProjectWorkspaceFolder(model, folderPath);
	const entries = browserEntries(model, folderPath);
	return (
		<GroupedFlashList
			data={entries}
			extraData={model}
			renderEntry={(row) => <BrowserEntryRow model={model} row={row} push={push} />}
			refreshControl={
				<RefreshControl
					refreshing={refreshing}
					onRefresh={() => {
						setRefreshing(true);
						void model.refresh().finally(() => setRefreshing(false));
					}}
					colors={[systemColors.blue]}
				/>
			}
			contentContainerStyle={{ paddingBottom: 32 }}
			header={
				<>
					{folderPath === '' && model.hasPendingCoreDrafts ? (
						<M3Section>
							<DraftRestoreBanner
								label={
									model.pendingCoreDraftSummary
										? `Unsaved draft for ${model.pendingCoreDraftSummary}`
										: 'Unsaved draft available'
								}
								onRestore={model.restoreAllPendingDrafts}
								onDiscard={model.discardAllPendingDrafts}
							/>
						</M3Section>
					) : null}
					{model.readOnlyReason !== undefined ? (
						<M3Section>
							<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 16 }}>
								<Icon name="lock" size={14} color={colors.secondaryLabel} />
								<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel, flex: 1 }]}>
									{model.readOnlyReason}
								</Text>
							</View>
						</M3Section>
					) : null}
					<View style={{ height: 12 }} />
				</>
			}
			footer={
				<>
					<FilesStatus
						model={model}
						folderPath={folderPath}
						isEmpty={model.childEntries(folderPath).length === 0}
					/>
					{model.hasChanges ? (
						<View
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								gap: 8,
								paddingHorizontal: 32,
								paddingTop: 16
							}}
						>
							<View
								style={{
									width: 8,
									height: 8,
									borderRadius: 4,
									backgroundColor: systemColors.orange
								}}
							/>
							<Text style={[m3Type.bodySmall, { color: systemColors.orange }]}>
								Unsaved changes
							</Text>
						</View>
					) : null}
					{model.errorMessage !== undefined ? (
						<View
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								gap: 8,
								paddingHorizontal: 32,
								paddingTop: 12
							}}
						>
							<Icon name="exclamationmark.triangle" size={14} color={systemColors.red} />
							<Text style={[m3Type.bodySmall, { color: systemColors.red, flex: 1 }]}>
								{model.errorMessage}
							</Text>
							{onGoToError ? (
								<Pressable
									onPress={onGoToError}
									accessibilityRole="button"
									android_ripple={{ color: m3.primaryContainer, borderless: true }}
									style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
								>
									<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Go to Error</Text>
								</Pressable>
							) : null}
							{model.retryLoad ? (
								<Pressable
									onPress={model.retryLoad}
									accessibilityRole="button"
									android_ripple={{ color: m3.primaryContainer, borderless: true }}
									style={{ paddingHorizontal: 8, minHeight: 48, justifyContent: 'center' }}
								>
									<Text style={[m3Type.labelLarge, { color: m3.primary }]}>Retry</Text>
								</Pressable>
							) : null}
						</View>
					) : null}
				</>
			}
		/>
	);
}

function WorkspaceContent({
	model,
	destination,
	push,
	navigation,
	onGoToError
}: {
	model: Model;
	destination: ProjectFilesDestination;
	push: (d: ProjectFilesDestination) => void;
	navigation: ComposeNavigation;
	onGoToError?: () => void;
}) {
	const composeJump =
		model.editorJump?.target.kind === 'compose' ? model.editorJump.jump : undefined;
	const composeDraftBanner = model.hasPendingComposeDraft ? (
		<DraftRestoreBanner
			label="Saved draft available"
			onRestore={model.restoreComposeDraft}
			onDiscard={model.discardComposeDraft}
		/>
	) : undefined;
	const envDraftBanner = model.hasPendingEnvDraft ? (
		<DraftRestoreBanner
			label="Saved draft available"
			onRestore={model.restoreEnvDraft}
			onDiscard={model.discardEnvDraft}
		/>
	) : undefined;
	switch (destination.kind) {
		case 'compose':
			if (model.previewEnabled) {
				return (
					<NativeEditor
						model={model}
						session={`project-compose:${model.projectID}`}
						screen="editor"
						title={model.composeFileName}
						text={model.composeContent}
						setText={model.setComposeContent}
						readOnly={!model.canEdit}
						readOnlyReason={model.readOnlyReason}
						folderPath=""
						navigation={navigation}
						jumpTo={composeJump}
						draftBanner={composeDraftBanner}
						onGoToError={onGoToError}
					/>
				);
			}
			return (
				<TextFileEditor
					text={model.composeContent}
					onChangeText={model.setComposeContent}
					language="yaml"
					readOnly={!model.canEdit}
					readOnlyMessage={model.readOnlyReason}
					isLoading={false}
					errorMessage={model.errorMessage}
					onRetry={model.retryLoad}
					onGoToError={onGoToError}
					jumpTo={composeJump}
					draftBanner={composeDraftBanner}
				/>
			);
		case 'env':
			if (model.previewEnabled) {
				return (
					<NativeEditor
						model={model}
						session={`project-env:${model.projectID}`}
						screen="envEditor"
						title=".env"
						text={model.envContent}
						setText={model.setEnvContent}
						readOnly={!model.canEditEnv}
						readOnlyReason={model.envReadOnlyReason}
						folderPath=""
						navigation={navigation}
						draftBanner={envDraftBanner}
						onGoToError={onGoToError}
					/>
				);
			}
			return (
				<TextFileEditor
					text={model.envContent}
					onChangeText={model.setEnvContent}
					language="env"
					readOnly={!model.canEditEnv}
					readOnlyMessage={model.envReadOnlyReason}
					isLoading={false}
					errorMessage={model.errorMessage}
					onRetry={model.retryLoad}
					onGoToError={onGoToError}
					draftBanner={envDraftBanner}
				/>
			);
		case 'files':
			return <FilesBrowser model={model} folderPath="" push={push} onGoToError={onGoToError} />;
		case 'folder':
			return (
				<FilesBrowser
					model={model}
					folderPath={destination.path}
					push={push}
					onGoToError={onGoToError}
				/>
			);
		case 'managedFile':
			return (
				<ManagedFileEditor
					model={model}
					path={destination.path}
					navigation={navigation}
					onGoToError={onGoToError}
				/>
			);
	}
}

export function ProjectFilesScreen() {
	const model = useProjectFilesWorkspace();
	const [path, setPath] = useState<string[]>([]);
	const [rootDestination] = useState(() => model.selected);
	const rootKey = encodeDestination(rootDestination);
	const selectedKey = encodeDestination(model.selected);
	const lastSelectedKey = useRef(rootKey);
	useEffect(() => {
		const previous = lastSelectedKey.current;
		lastSelectedKey.current = selectedKey;
		setPath((stack) => nextNavigationPath(stack, rootKey, previous, selectedKey));
	}, [rootKey, selectedKey]);
	const current = decodeDestination(path.at(-1) ?? rootKey);
	const isRoot = path.length === 0;
	const { done } = model;
	const push = (destination: ProjectFilesDestination) =>
		setPath((stack) => [...stack, encodeDestination(destination)]);
	const pop = () => setPath((stack) => stack.slice(0, -1));
	const navigateTo = (destination: ProjectFilesDestination) =>
		setPath((stack) => pathShowing(stack, rootKey, encodeDestination(destination)));
	const onGoToError =
		model.validationError?.line !== undefined
			? () => model.goToValidationError(navigateTo)
			: undefined;

	useFocusEffect(
		useCallback(() => {
			const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
				if (isRoot) done();
				else setPath((stack) => stack.slice(0, -1));
				return true;
			});
			return () => subscription.remove();
		}, [isRoot, done])
	);

	const nav = useProjectNavigation();
	const [chromeItems, setChromeItems] = useState<AndroidToolbarItem[]>([]);
	const navigation = useMemo<ComposeNavigation>(
		() => ({
			push: (destination) => nav.openComposeEditor(encodeComposeDestination(destination)),
			mode: 'embedded',
			setChromeItems
		}),
		[nav]
	);
	const combined =
		model.previewEnabled &&
		(current.kind === 'compose' ||
			current.kind === 'env' ||
			(current.kind === 'managedFile' && nativeManagedScreen(model, current.path) !== undefined));

	const folderPath = destinationFolderPath(current);
	const showReviewDeploy = model.canEditEnv && model.canDeploy && model.hasChanges;
	const editorMenu: AndroidMenuItem[] = [
		...(showReviewDeploy
			? [
					{
						id: 'review-deploy',
						title: 'Save and Deploy…',
						disabled: model.isSaving,
						onPress: model.reviewAndDeploy
					}
				]
			: []),
		...(model.openHistory
			? [{ id: 'history', title: 'Compose History', onPress: model.openHistory }]
			: []),
		...(model.canEdit && model.composeContent
			? [{ id: 'resolve', title: 'Resolve Variables', onPress: model.resolveVariables }]
			: []),
		{ id: 'reload', title: 'Reload', onPress: model.reload }
	];
	const menu: AndroidMenuItem[] = [
		...(showReviewDeploy
			? [
					{
						id: 'review-deploy',
						title: 'Save and Deploy…',
						disabled: model.isSaving,
						onPress: model.reviewAndDeploy
					}
				]
			: []),
		...(model.advanced
			? [
					{
						id: 'new-file',
						title: 'New File',
						disabled: !model.canEdit,
						onPress: () => model.newFile(folderPath)
					},
					{
						id: 'new-folder',
						title: 'New Folder',
						disabled: !model.canEdit,
						onPress: () => model.newFolder(folderPath)
					}
				]
			: []),
		{ id: 'reload', title: 'Reload', onPress: model.reload }
	];
	const previewMenu: AndroidMenuItem[] = projectFileActions(model, folderPath).map((action) => ({
		id: action.id,
		title: action.title,
		disabled: action.disabled,
		onPress: action.onPress
	}));
	const loading = model.isLoading && !model.hasLoaded;

	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen
				options={{
					title: loading ? 'Project Files' : destinationTitle(model, current),
					gestureEnabled: !model.hasChanges,
					headerBackVisible: false
				}}
			/>
			<AndroidToolbar
				placement="left"
				items={[
					isRoot
						? { kind: 'button', id: 'done', icon: 'xmark', label: 'Done', onPress: model.done }
						: { kind: 'button', id: 'back', icon: 'chevron.left', label: 'Back', onPress: pop }
				]}
			/>
			<AndroidToolbar
				items={[
					...(combined
						? chromeItems
						: current.kind === 'compose' && editorMenu.length > 1
							? [
									{
										kind: 'menu',
										id: 'editor',
										icon: 'ellipsis',
										label: 'Editor actions',
										items: editorMenu
									} as const
								]
							: !model.previewEnabled &&
								  current.kind !== 'files' &&
								  current.kind !== 'folder' &&
								  !showReviewDeploy
								? []
								: [
										model.previewEnabled
											? ({
													kind: 'menu',
													id: 'add',
													icon: 'ellipsis',
													label: 'Project file actions',
													items: previewMenu
												} as const)
											: ({
													kind: 'menu',
													id: 'add',
													icon:
														model.advanced &&
														(current.kind === 'files' || current.kind === 'folder')
															? 'plus'
															: 'ellipsis',
													label:
														model.advanced &&
														(current.kind === 'files' || current.kind === 'folder')
															? 'Add file or folder'
															: 'Project file actions',
													items: menu
												} as const)
									]),
					...(model.isSaving
						? [{ kind: 'spinner', id: 'save', label: 'Save' } as const]
						: model.canEditEnv && model.hasChanges
							? [
									{
										kind: 'button',
										id: 'save',
										icon: 'checkmark',
										label: 'Save',
										onPress: model.save
									} as const
								]
							: [])
				]}
			/>
			{loading ? (
				<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
					<ArcaneLoadingView label="Loading files..." />
				</View>
			) : (
				<View style={{ flex: 1 }} pointerEvents={model.isSaving ? 'none' : 'auto'}>
					{current.kind === 'compose' && model.restoreNotice ? (
						<Text
							style={[
								m3Type.bodySmall,
								{ paddingVertical: 6, paddingHorizontal: 16, color: colors.secondaryLabel }
							]}
						>
							{model.restoreNotice}
						</Text>
					) : null}
					<WorkspaceContent
						model={model}
						destination={current}
						push={push}
						navigation={navigation}
						onGoToError={onGoToError}
					/>
				</View>
			)}
			{model.isSaving ? (
				<View style={{ position: 'absolute', top: 8, alignSelf: 'center' }}>
					<ActivityIndicator />
				</View>
			) : null}
			<DeleteConfirmationHost hostID={projectFilesConfirmationHost} />
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
