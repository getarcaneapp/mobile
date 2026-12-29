import { Stack, useFocusEffect, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import {
	BackHandler,
	Keyboard,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View
} from 'react-native';

import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { CodeEditor } from '@/ui/components/code-editor';
import { noFormError } from '@/ui/components/form-error-state';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup, MaterialSectionHeader } from '@/ui/material/list';

import { M3Section } from '@/features/containers/android-material';
import { AndroidToolbar } from '@/features/containers/android-toolbar';

import { FullScreenDialog, ripple, TextAction } from '@/features/compose/compose-android-kit';
import { encodeComposeDestination } from '@/features/compose/compose-destinations';
import {
	makeSessionID,
	useComposeSessionError,
	useComposeSessionHost
} from '@/features/compose/compose-session';
import { DeleteConfirmationHost } from '@/ui/components/delete-confirmation';
import { monoFamily } from '@/ui/components/type-scale';

import {
	draftFileDetailLines,
	projectDraftFileNames,
	useDraftFileDetails,
	type ProjectDraftFile
} from './project-draft-files';
import { ProjectFileBrowserRow } from './project-file-row';
import { useProjectNavigation } from './project-routes';
import {
	createProjectConfirmationHost,
	useCreateProject,
	type CreateProjectModel
} from './use-create-project';
import { AdvancedGate } from '@/features/navigation/advanced-gate';

function DraftFileRow({
	file,
	detail,
	onPress
}: {
	file: ProjectDraftFile;
	detail: string;
	onPress: () => void;
}) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			android_ripple={ripple}
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				minHeight: 72,
				paddingHorizontal: 16,
				paddingVertical: 12
			}}
		>
			<ProjectFileBrowserRow
				name={projectDraftFileNames[file]}
				detail={detail}
				detailLines={draftFileDetailLines}
				systemImage={file === 'compose' ? 'doc.text' : 'key.horizontal'}
				isDirectory={false}
			/>
		</Pressable>
	);
}

function DraftFileEditor({ model, file }: { model: CreateProjectModel; file: ProjectDraftFile }) {
	const isCompose = file === 'compose';
	return (
		<View style={StyleSheet.absoluteFill}>
			<FormErrorLayout
				error={isCompose ? model.composeError : noFormError}
				action={
					model.canGoToError
						? { title: 'Go to Error', onPress: () => void model.goToError() }
						: undefined
				}
				announces={false}
			>
				<View style={{ flex: 1, backgroundColor: colors.systemBackground }}>
					<CodeEditor
						text={isCompose ? model.composeContent : model.envContent}
						onChangeText={isCompose ? model.setComposeContent : model.setEnvContent}
						language={isCompose ? 'yaml' : 'env'}
						jumpTo={isCompose ? model.composeJump : undefined}
						accessibilityLabel={projectDraftFileNames[file]}
					/>
				</View>
			</FormErrorLayout>
		</View>
	);
}

function ComposePreviewSection({
	model,
	details,
	envSession,
	openCompose
}: {
	model: CreateProjectModel;
	details: Record<ProjectDraftFile, string>;
	envSession: string;
	openCompose: () => void;
}) {
	const nav = useProjectNavigation();
	return (
		<M3Section title="Compose · Preview">
			<DraftFileRow file="compose" detail={details.compose} onPress={openCompose} />
			<DraftFileRow
				file="env"
				detail={details.env}
				onPress={() =>
					nav.openComposeEditor(
						encodeComposeDestination({
							screen: 'envEditor',
							binding: { session: envSession },
							readOnly: false,
							title: projectDraftFileNames.env
						})
					)
				}
			/>
			<TextAction title="Import YAML File" onPress={model.importYAMLFile} />
			<TextAction title="Convert Docker Run Command" onPress={() => model.setShowDockerRun(true)} />
			<Text
				style={[
					m3Type.bodySmall,
					{ color: colors.secondaryLabel, paddingHorizontal: 16, paddingBottom: 12 }
				]}
			>
				Paste YAML in the YAML tab of the editor.
			</Text>
		</M3Section>
	);
}

function DockerRunDialog({ model }: { model: CreateProjectModel }) {
	return (
		<FullScreenDialog
			visible={model.showDockerRun}
			title="Import Command"
			onClose={() => model.setShowDockerRun(false)}
		>
			<M3Section title="Docker Run Command">
				<TextInput
					value={model.dockerRun}
					onChangeText={model.setDockerRun}
					multiline
					autoCapitalize="none"
					autoCorrect={false}
					accessibilityLabel="Docker Run Command"
					style={[
						m3Type.bodyLarge,
						{
							color: colors.label,
							minHeight: 180,
							padding: 16,
							textAlignVertical: 'top',
							fontFamily: monoFamily
						}
					]}
				/>
			</M3Section>
			<M3Section>
				<Text
					style={[
						m3Type.bodyMedium,
						{ color: colors.label, paddingHorizontal: 16, paddingVertical: 14 }
					]}
				>
					Conversion replaces the Compose and environment drafts after you confirm.
				</Text>
				<TextAction
					title="Convert and Replace Draft"
					onPress={model.convertDockerRun}
					disabled={model.dockerRun === '' || model.isLoading}
				/>
			</M3Section>
		</FullScreenDialog>
	);
}

function CreateProjectScreenContent() {
	const model = useCreateProject();
	const nav = useProjectNavigation();
	const [composeSession] = useState(() => makeSessionID('create-compose'));
	const [envSession] = useState(() => makeSessionID('create-env'));
	useComposeSessionHost(composeSession, model.composeContent, model.setComposeContent);
	useComposeSessionHost(envSession, model.envContent, model.setEnvContent);
	useComposeSessionError(composeSession, model.composeError);
	const isFocused = useIsFocused();
	const { openFile } = model;
	const details = useDraftFileDetails(
		model.composeContent,
		model.envContent,
		openFile !== undefined || !isFocused
	);
	useFocusEffect(
		useCallback(() => {
			if (!model.openFile && !model.dismissDisabled) return;
			const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
				if (model.openFile) model.showFile(undefined);
				else model.cancel();
				return true;
			});
			return () => subscription.remove();
		}, [model])
	);
	const openCompose = () =>
		nav.openComposeEditor(
			encodeComposeDestination({
				screen: 'editor',
				binding: { session: composeSession },
				readOnly: false,
				title: projectDraftFileNames.compose
			})
		);
	const recheckCompose = useEffectEvent(() => {
		model.recheckCompose();
	});
	useEffect(() => {
		if (isFocused) recheckCompose();
	}, [isFocused]);
	const openDraftFile = (file: ProjectDraftFile) => {
		Keyboard.dismiss();
		model.showFile(file);
	};
	const goToError = () => {
		if (!model.previewEnabled) model.goToError();
		else if (model.goToError(composeSession)) openCompose();
	};
	return (
		<>
			<Stack.Screen
				options={{
					title: openFile ? projectDraftFileNames[openFile] : 'Create Project',
					gestureEnabled: !model.dismissDisabled
				}}
			/>
			<AndroidToolbar
				placement="left"
				items={[
					openFile
						? {
								kind: 'button',
								id: 'back',
								icon: 'chevron.left',
								label: 'Back',
								onPress: () => model.showFile(undefined)
							}
						: {
								kind: 'button',
								id: 'cancel',
								icon: 'xmark',
								label: 'Cancel',
								onPress: model.cancel
							}
				]}
			/>
			{openFile ? null : (
				<AndroidToolbar
					items={[
						model.isLoading
							? { kind: 'spinner', id: 'create', label: model.previewEnabled ? 'Review' : 'Create' }
							: {
									kind: 'button',
									id: 'create',
									icon: 'checkmark',
									label: model.previewEnabled ? 'Review' : 'Create',
									disabled: !model.canCreate,
									onPress: model.create
								}
					]}
				/>
			)}
			<View style={{ flex: 1 }}>
				<View
					style={{ flex: 1 }}
					importantForAccessibility={openFile ? 'no-hide-descendants' : 'auto'}
				>
					<FormErrorLayout
						error={model.formError}
						action={model.canGoToError ? { title: 'Go to Error', onPress: goToError } : undefined}
					>
						<ScrollView
							style={{ backgroundColor: colors.systemGroupedBackground }}
							contentContainerStyle={{ paddingBottom: 32 }}
							keyboardShouldPersistTaps="handled"
							pointerEvents={model.isLoading ? 'none' : 'auto'}
						>
							{model.hasPendingDraft ? (
								<M3Section>
									<View
										style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
									>
										<Icon name="clock.arrow.circlepath" size={18} color={systemColors.orange} />
										<Text style={[m3Type.bodyMedium, { color: colors.label, flex: 1 }]}>
											Unsaved project draft available
										</Text>
									</View>
									<TextAction title="Restore Draft" onPress={model.restoreDraft} />
									<TextAction
										title="Discard Draft"
										onPress={model.discardPendingDraft}
										destructive
									/>
								</M3Section>
							) : null}

							<M3Section title="Project Name">
								<FormTextField
									title="Name"
									placeholder="my-app"
									text={model.name}
									onChangeText={model.setName}
									autocapitalization="never"
									autocorrectionDisabled
								/>
							</M3Section>

							{model.isPrefilled ? (
								model.templateLabel !== undefined ? (
									<M3Section title="Template">
										<View
											style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 }}
										>
											<Icon name="doc.text.fill" size={20} color={systemColors.indigo} />
											<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>
												{model.templateLabel}
											</Text>
											<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
												Loaded
											</Text>
										</View>
									</M3Section>
								) : null
							) : model.canBrowseTemplates ? (
								<M3Section title="Template">
									{model.isLoadingTemplates ? (
										<View style={{ padding: 16, alignItems: 'center' }}>
											<ArcaneLoadingView label="Loading templates..." />
										</View>
									) : model.templates.length === 0 ? (
										<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel, padding: 16 }]}>
											No templates available
										</Text>
									) : (
										<>
											<FormPicker
												title="Use Template"
												selection={model.selectedTemplateID}
												onSelectionChange={model.selectTemplate}
												options={[
													{ label: 'Blank', value: '' },
													...model.templates.map((t) => ({ label: t.name, value: t.id }))
												]}
											/>
											{model.selectedTemplate ? (
												<Text
													style={[
														m3Type.bodySmall,
														{
															color: colors.secondaryLabel,
															paddingHorizontal: 16,
															paddingBottom: 12
														}
													]}
												>
													{model.selectedTemplate.description}
												</Text>
											) : null}
										</>
									)}
								</M3Section>
							) : null}

							{model.previewEnabled ? (
								<ComposePreviewSection
									model={model}
									details={details}
									envSession={envSession}
									openCompose={openCompose}
								/>
							) : (
								<View>
									<View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: 16 }}>
										<View style={{ flex: 1 }}>
											<MaterialSectionHeader title="Files" />
										</View>
										<Pressable
											onPress={model.openVariables}
											disabled={model.composeContent === ''}
											accessibilityRole="button"
											hitSlop={16}
											style={{
												flexDirection: 'row',
												alignItems: 'center',
												gap: 4,
												paddingTop: 14,
												opacity: model.composeContent === '' ? 0.4 : 1
											}}
										>
											<Icon name="curlybraces" size={14} color={m3.primary} />
											<Text style={[m3Type.labelMedium, { color: m3.primary }]}>Variables</Text>
										</Pressable>
									</View>
									<MaterialListGroup>
										<DraftFileRow
											file="compose"
											detail={details.compose}
											onPress={() => openDraftFile('compose')}
										/>
										<DraftFileRow
											file="env"
											detail={details.env}
											onPress={() => openDraftFile('env')}
										/>
									</MaterialListGroup>
								</View>
							)}
						</ScrollView>
					</FormErrorLayout>
				</View>
				{openFile ? <DraftFileEditor model={model} file={openFile} /> : null}
			</View>
			<DockerRunDialog model={model} />
			<DeleteConfirmationHost hostID={createProjectConfirmationHost} />
		</>
	);
}

export function CreateProjectScreen() {
	return (
		<AdvancedGate>
			<CreateProjectScreenContent />
		</AdvancedGate>
	);
}
