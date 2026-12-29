import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Host } from '@/ui/host';
import {
	Button,
	Form,
	HStack,
	Label,
	NavigationDestination,
	NavigationLink,
	NavigationStack,
	Picker,
	ProgressView,
	RNHostView,
	Section,
	Spacer,
	Text,
	Toolbar,
	ToolbarItem,
	VStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	disabled,
	font,
	foregroundStyle,
	frame,
	navigationBarTitleDisplayMode,
	navigationTitle,
	scaleEffect,
	tint,
	tag
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { encodeComposeDestination } from '@/features/compose/compose-destinations';
import { makeSessionID, useComposeSessionHost } from '@/features/compose/compose-session';
import { ComposeDestinationView } from '@/features/compose/ios/compose-destination-view.ios';
import { BoundField, plainTextInput, Sheet } from '@/features/compose/ios/compose-ui.ios';
import { DeleteConfirmationHost } from '@/ui/components/delete-confirmation';

import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { CodeEditor } from '@/ui/components/code-editor';
import { noFormError } from '@/ui/components/form-error-state';
import { FormTextField } from '@/ui/components/form-fields';

import {
	draftFileDetailLines,
	projectDraftFileNames,
	useDraftFileDetails,
	type ProjectDraftFile
} from './project-draft-files';
import { ProjectFileBrowserRow } from './project-file-row';
import {
	createProjectConfirmationHost,
	useCreateProject,
	type CreateProjectModel
} from './use-create-project';
import { AdvancedGate } from '@/features/navigation/advanced-gate';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';

function DraftFileLink({
	file,
	detail,
	value
}: {
	file: ProjectDraftFile;
	detail: string;
	value: string;
}) {
	return (
		<NavigationLink value={value}>
			<ProjectFileBrowserRow
				name={projectDraftFileNames[file]}
				detail={detail}
				detailLines={draftFileDetailLines}
				systemImage={file === 'compose' ? 'doc.text' : 'key.horizontal'}
				isDirectory={false}
				showsDisclosure={false}
			/>
		</NavigationLink>
	);
}

function DraftFileEditor({ model, file }: { model: CreateProjectModel; file: ProjectDraftFile }) {
	const isCompose = file === 'compose';
	return (
		<VStack
			modifiers={[
				frame({ maxWidth: Infinity, maxHeight: Infinity }),
				navigationTitle(projectDraftFileNames[file]),
				navigationBarTitleDisplayMode('inline')
			]}
		>
			<FormErrorLayout
				error={isCompose ? model.composeError : noFormError}
				action={
					model.canGoToError
						? { title: 'Go to Error', onPress: () => void model.goToError() }
						: undefined
				}
				announces={false}
			>
				<RNHostView>
					<View style={{ flex: 1 }}>
						<CodeEditor
							key={isCompose ? model.composeEditorID : undefined}
							text={isCompose ? model.composeContent : model.envContent}
							onChangeText={isCompose ? model.setComposeContent : model.setEnvContent}
							language={isCompose ? 'yaml' : 'env'}
							jumpTo={isCompose ? model.composeJump : undefined}
							accessibilityLabel={projectDraftFileNames[file]}
						/>
					</View>
				</RNHostView>
			</FormErrorLayout>
		</VStack>
	);
}

function ComposePreviewSection({
	model,
	details,
	composeDestination,
	envDestination
}: {
	model: CreateProjectModel;
	details: Record<ProjectDraftFile, string>;
	composeDestination: string;
	envDestination: string;
}) {
	return (
		<Section title="Compose · Preview">
			<DraftFileLink file="compose" detail={details.compose} value={composeDestination} />
			<DraftFileLink file="env" detail={details.env} value={envDestination} />
			<Button label="Import YAML File" onPress={model.importYAMLFile} />
			<Button label="Convert Docker Run Command" onPress={() => model.setShowDockerRun(true)} />
			<Text
				modifiers={[
					font({ textStyle: 'caption' }),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' })
				]}
			>
				Paste YAML in the YAML tab of the editor.
			</Text>
		</Section>
	);
}

function DockerRunSheet({ model }: { model: CreateProjectModel }) {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	return (
		<NavigationStack>
			<Toolbar>
				<Form
					modifiers={[
						...sheetGlassModifiers(),
						navigationTitle('Import Command'),
						...plainTextInput
					]}
				>
					<Section title="Docker Run Command">
						<BoundField
							placeholder=""
							value={model.dockerRun}
							onChange={model.setDockerRun}
							axis="vertical"
							modifiers={[
								frame({ minHeight: 180, alignment: 'topLeading' }),
								font({ textStyle: 'body', design: 'monospaced' })
							]}
						/>
					</Section>
					<Text>Conversion replaces the Compose and environment drafts after you confirm.</Text>
					<Button
						label="Convert and Replace Draft"
						onPress={model.convertDockerRun}
						modifiers={[disabled(model.dockerRun === '' || model.isLoading)]}
					/>
				</Form>
				<Toolbar.Content>
					<ToolbarItem placement="cancellationAction">
						<Button
							label="Cancel"
							onPress={() => model.setShowDockerRun(false)}
							modifiers={toolbarSymbol}
						/>
					</ToolbarItem>
				</Toolbar.Content>
			</Toolbar>
		</NavigationStack>
	);
}

function CreateProjectScreenContent() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useCreateProject();
	const [previewPath, setPreviewPath] = useState<string[]>([]);
	const [composeSession] = useState(() => makeSessionID('create-compose'));
	const [envSession] = useState(() => makeSessionID('create-env'));
	useComposeSessionHost(composeSession, model.composeContent, model.setComposeContent);
	useComposeSessionHost(envSession, model.envContent, model.setEnvContent);

	const composeDestination = encodeComposeDestination({
		screen: 'editor',
		binding: { session: composeSession },
		readOnly: false,
		title: ''
	});
	const envDestination = encodeComposeDestination({
		screen: 'envEditor',
		binding: { session: envSession },
		readOnly: false,
		title: ''
	});
	const path = model.previewEnabled ? previewPath : model.openFile ? [model.openFile] : [];
	const details = useDraftFileDetails(model.composeContent, model.envContent, path.length > 0);

	const changePath = (next: string[]) => {
		if (model.previewEnabled) {
			setPreviewPath(next);
			if (next.length === 0) model.recheckCompose();
		} else {
			model.showFile(next[0] as ProjectDraftFile | undefined);
		}
	};
	const goToError = () => {
		if (!model.previewEnabled) model.goToError();
		else if (model.goToError(composeSession)) setPreviewPath([composeDestination]);
	};
	const goToErrorAction = model.canGoToError
		? { title: 'Go to Error', onPress: goToError }
		: undefined;

	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ gestureEnabled: !model.dismissDisabled }} />
			<Host style={{ flex: 1 }}>
				<NavigationStack path={path} onPathChange={changePath}>
					<Toolbar>
						<FormErrorLayout error={model.formError} action={goToErrorAction}>
							<Form
								modifiers={[
									...sheetGlassModifiers(),
									navigationTitle('Create Project'),
									navigationBarTitleDisplayMode('inline'),
									disabled(model.isLoading)
								]}
							>
								{model.hasPendingDraft ? (
									<Section>
										<Label
											title="Unsaved project draft available"
											systemImage="clock.arrow.circlepath"
											modifiers={[
												font({ textStyle: 'subheadline' }),
												foregroundStyle(systemColors.orange)
											]}
										/>
										<Button label="Restore Draft" onPress={model.restoreDraft} />
										<Button
											label="Discard Draft"
											role="destructive"
											onPress={model.discardPendingDraft}
											modifiers={[tint(systemColors.red)]}
										/>
									</Section>
								) : null}

								<Section title="Project Name">
									<FormTextField
										title="Name"
										placeholder="my-app"
										text={model.name}
										onChangeText={model.setName}
										autocapitalization="never"
										autocorrectionDisabled
									/>
								</Section>

								{model.isPrefilled ? (
									model.templateLabel !== undefined ? (
										<Section title="Template">
											<HStack>
												<Image
													systemName="doc.text.fill"
													modifiers={[foregroundStyle(systemColors.indigo)]}
												/>
												<Text>{model.templateLabel}</Text>
												<Spacer />
												<Text
													modifiers={[
														font({ textStyle: 'caption' }),
														foregroundStyle({ type: 'hierarchical', style: 'secondary' })
													]}
												>
													Loaded
												</Text>
											</HStack>
										</Section>
									) : null
								) : model.canBrowseTemplates ? (
									<Section title="Template">
										{model.isLoadingTemplates ? (
											<ArcaneLoadingViewSwiftUI label="Loading templates..." />
										) : model.templates.length === 0 ? (
											<Text
												modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}
											>
												No templates available
											</Text>
										) : (
											<>
												<Picker
													label="Use Template"
													modifiers={[tint(colors.secondaryLabel)]}
													selection={model.selectedTemplateID}
													onSelectionChange={(value: string) => model.selectTemplate(value)}
												>
													<Text modifiers={[tag('')]}>Blank</Text>
													{model.templates.map((template) => (
														<Text key={template.id} modifiers={[tag(template.id)]}>
															{template.name}
														</Text>
													))}
												</Picker>
												{model.selectedTemplate ? (
													<Text
														modifiers={[
															font({ textStyle: 'caption' }),
															foregroundStyle({ type: 'hierarchical', style: 'secondary' })
														]}
													>
														{model.selectedTemplate.description}
													</Text>
												) : null}
											</>
										)}
									</Section>
								) : null}

								{model.previewEnabled ? (
									<ComposePreviewSection
										model={model}
										details={details}
										composeDestination={composeDestination}
										envDestination={envDestination}
									/>
								) : (
									<Section
										header={
											<HStack>
												<Text>Files</Text>
												<Spacer />
												<Button
													onPress={model.openVariables}
													modifiers={[disabled(model.composeContent === '')]}
												>
													<Label
														title="Variables"
														systemImage="curlybraces"
														modifiers={[font({ textStyle: 'caption' })]}
													/>
												</Button>
											</HStack>
										}
									>
										<DraftFileLink file="compose" detail={details.compose} value="compose" />
										<DraftFileLink file="env" detail={details.env} value="env" />
									</Section>
								)}
							</Form>
						</FormErrorLayout>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button label="Cancel" onPress={model.cancel} modifiers={toolbarSymbol} />
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								{model.isLoading ? (
									<ProgressView modifiers={[scaleEffect(0.8)]} />
								) : (
									<Button
										label={model.previewEnabled ? 'Review' : 'Create'}
										onPress={model.create}
										modifiers={[disabled(!model.canCreate), ...toolbarSymbol]}
									/>
								)}
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
					{model.previewEnabled ? (
						previewPath.map((value) => (
							<NavigationDestination key={value} value={value}>
								{value === composeDestination ? (
									<FormErrorLayout
										error={model.composeError}
										action={goToErrorAction}
										announces={false}
									>
										<ComposeDestinationView value={value} />
									</FormErrorLayout>
								) : (
									<ComposeDestinationView value={value} />
								)}
							</NavigationDestination>
						))
					) : (
						<>
							<NavigationDestination value="compose">
								<DraftFileEditor model={model} file="compose" />
							</NavigationDestination>
							<NavigationDestination value="env">
								<DraftFileEditor model={model} file="env" />
							</NavigationDestination>
						</>
					)}
				</NavigationStack>
				<Sheet isPresented={model.showDockerRun} onDismiss={() => model.setShowDockerRun(false)}>
					<DockerRunSheet model={model} />
				</Sheet>
			</Host>
			<DeleteConfirmationHost hostID={createProjectConfirmationHost} />
		</View>
	);
}

export function CreateProjectScreen() {
	return (
		<AdvancedGate>
			<CreateProjectScreenContent />
		</AdvancedGate>
	);
}
