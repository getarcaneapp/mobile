import {
	Button,
	ContentUnavailableView,
	Form,
	HStack,
	Label,
	NavigationStack,
	ProgressView,
	Section,
	Text,
	Toggle,
	Toolbar,
	ToolbarItem
} from '@expo/ui/swift-ui';
import {
	disabled,
	font,
	foregroundStyle,
	navigationBarTitleDisplayMode,
	navigationTitle
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import { pluralCount } from '@/core/plural';
import { systemColors } from '@/theme/colors';
import { FormPicker, FormSecureField, FormTextField } from '@/ui/components/form-fields';
import { sheetGlassModifiers } from '@/ui/components/swiftui-surfaces';
import { useAppAccentToolbarSymbol } from '@/ui/components/swiftui-toolbar';
import { Host } from '@/ui/host';
import { ToastHost } from '@/ui/toast';

import { testedKeysPreview } from './secret-providers-logic';
import {
	useSecretProviderEditor,
	type ProviderFieldModel,
	type SecretProviderEditorModel
} from './use-secret-provider-editor';

function ErrorText({ message }: { message: string | undefined }) {
	if (message === undefined) return null;
	return (
		<Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(systemColors.red)]}>
			{message}
		</Text>
	);
}

function DefinitionField({
	model,
	item
}: {
	model: SecretProviderEditorModel;
	item: ProviderFieldModel;
}) {
	const { field } = item;
	const helper = field.description;
	let control;
	if (item.kind === 'credential') {
		control = (
			<>
				<FormSecureField
					title={field.label}
					placeholder={item.placeholder}
					text={item.value}
					onChangeText={(text) => model.setCredential(field.key, text)}
					helper={helper}
					disabled={item.isCleared}
				/>
				{item.canClear ? (
					<Toggle
						label="Clear Saved Value"
						isOn={item.isCleared}
						onIsOnChange={(isOn) => model.setCredentialCleared(field.key, isOn)}
					/>
				) : null}
			</>
		);
	} else if (field.options.length > 0) {
		control = (
			<FormPicker
				title={field.label}
				selection={item.value}
				onSelectionChange={(value) => model.setInput(field.key, value)}
				options={field.options.map((option) => ({ label: option.label, value: option.value }))}
				helper={helper}
			/>
		);
	} else {
		control = (
			<FormTextField
				title={field.label}
				placeholder={item.placeholder}
				text={item.value}
				onChangeText={(text) => model.setInput(field.key, text)}
				autocapitalization="never"
				autocorrectionDisabled
				monospaced
				axis={field.multiline ? 'vertical' : 'horizontal'}
				lineLimit={field.multiline ? { min: 3, max: 8 } : undefined}
				helper={helper}
			/>
		);
	}
	return (
		<>
			{control}
			<ErrorText message={item.error} />
		</>
	);
}

function TestSection({ model }: { model: SecretProviderEditorModel }) {
	if (!model.canTest) return null;
	const { test } = model;
	return (
		<Section
			footer={
				test.kind === 'passed' && test.result.skippedKeyCount > 0 ? (
					<Text>{`${pluralCount(test.result.skippedKeyCount, 'key')} skipped because they are not valid variable names.`}</Text>
				) : undefined
			}
		>
			<HStack spacing={8}>
				<Button
					label="Test Connection"
					onPress={model.runTest}
					modifiers={[disabled(test.kind === 'running')]}
				/>
				{test.kind === 'running' ? <ProgressView /> : null}
			</HStack>
			{test.kind === 'failed' ? (
				<Label
					title={test.message}
					systemImage="xmark.octagon.fill"
					modifiers={[foregroundStyle(systemColors.red)]}
				/>
			) : null}
			{test.kind === 'passed' ? (
				<>
					<Label
						title={`${pluralCount(test.result.keyCount, 'key')} found`}
						systemImage="checkmark.circle.fill"
						modifiers={[foregroundStyle(systemColors.green)]}
					/>
					{test.result.keys.length > 0 ? (
						<Text
							modifiers={[
								font({ textStyle: 'footnote', design: 'monospaced' }),
								foregroundStyle({ type: 'hierarchical', style: 'secondary' })
							]}
						>
							{testedKeysPreview(test.result.keys)}
						</Text>
					) : null}
				</>
			) : null}
		</Section>
	);
}

function EditorForm({ model }: { model: SecretProviderEditorModel }) {
	const { draft } = model;
	return (
		<>
			<Section
				title="Provider"
				footer={model.presetDescription ? <Text>{model.presetDescription}</Text> : undefined}
			>
				<FormTextField
					title="Name"
					placeholder="Production vault"
					text={draft.name}
					onChangeText={model.setName}
					autocorrectionDisabled
				/>
				<ErrorText message={model.errors.name} />
				{model.presetsLoading ? (
					<HStack spacing={8}>
						<Text>Preset</Text>
						<ProgressView />
					</HStack>
				) : (
					<FormPicker
						title="Preset"
						selection={model.choice}
						onSelectionChange={model.setChoice}
						options={model.choiceOptions}
					/>
				)}
				<ErrorText message={model.presetsError} />
			</Section>

			{model.isCustom ? (
				<Section title="Definition">
					<FormTextField
						title="Definition"
						placeholder={model.customYAMLPlaceholder}
						text={draft.customYAML}
						onChangeText={model.setCustomYAML}
						autocapitalization="never"
						autocorrectionDisabled
						monospaced
						axis="vertical"
						lineLimit={{ min: 6, max: 16 }}
						layout="stacked"
					/>
					<ErrorText message={model.definitionError} />
				</Section>
			) : model.definitionError !== undefined ? (
				<Section>
					<ErrorText message={model.definitionError} />
				</Section>
			) : null}

			{model.visibleFields.length > 0 ? (
				<Section title="Connection">
					{model.visibleFields.map((item) => (
						<DefinitionField key={item.id} model={model} item={item} />
					))}
				</Section>
			) : null}

			<Section title="Keys">
				<FormTextField
					title={model.pathRequired ? 'Path (required)' : 'Path'}
					placeholder="/production"
					text={draft.path}
					onChangeText={model.setPath}
					autocapitalization="never"
					autocorrectionDisabled
					monospaced
					helper="Passed to the definition as the path to read."
				/>
				<ErrorText message={model.errors.path} />
				<FormTextField
					title="Key Prefix"
					placeholder="APP_"
					text={draft.keyPrefix}
					onChangeText={model.setKeyPrefix}
					autocapitalization="characters"
					autocorrectionDisabled
					monospaced
					helper="Added to the start of every fetched key."
				/>
			</Section>

			<Section>
				<Toggle label="Enabled" isOn={draft.enabled} onIsOnChange={model.setEnabled} />
				<Toggle
					label="Inject into All Containers"
					isOn={draft.injectIntoContainers}
					onIsOnChange={model.setInjectIntoContainers}
				/>
			</Section>

			<Section title="Scope">
				<Toggle
					label="All Agents"
					isOn={draft.allEnvironments}
					onIsOnChange={model.setAllEnvironments}
				/>
				{!draft.allEnvironments ? (
					model.environmentOptions.length === 0 ? (
						<ContentUnavailableView
							title="No Agents Available"
							systemImage="server.rack"
							description="Load agents or choose All Agents."
						/>
					) : (
						model.environmentOptions.map((environment) => (
							<Toggle
								key={environment.id}
								label={environment.name}
								isOn={model.isEnvironmentSelected(environment.id)}
								onIsOnChange={(isOn) => model.setEnvironmentSelected(environment.id, isOn)}
							/>
						))
					)
				) : null}
				<ErrorText message={model.errors.scope} />
			</Section>

			<TestSection model={model} />

			{model.errorMessage !== undefined ? (
				<Section>
					<Label
						title={model.errorMessage}
						systemImage="exclamationmark.triangle.fill"
						modifiers={[foregroundStyle(systemColors.red)]}
					/>
				</Section>
			) : null}
		</>
	);
}

export function SecretProviderEditorScreen() {
	const toolbarSymbol = useAppAccentToolbarSymbol();
	const model = useSecretProviderEditor();
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ gestureEnabled: !model.isSaving }} />
			<Host style={{ flex: 1 }}>
				<NavigationStack>
					<Toolbar>
						<Form
							modifiers={[
								...sheetGlassModifiers(),
								navigationTitle(model.title),
								navigationBarTitleDisplayMode('inline'),
								disabled(model.isSaving)
							]}
						>
							<EditorForm model={model} />
						</Form>
						<Toolbar.Content>
							<ToolbarItem placement="cancellationAction">
								<Button
									label="Cancel"
									onPress={model.cancel}
									modifiers={[disabled(model.isSaving), ...toolbarSymbol]}
								/>
							</ToolbarItem>
							<ToolbarItem placement="confirmationAction">
								{model.isSaving ? (
									<ProgressView />
								) : (
									<Button
										label="Save"
										onPress={model.save}
										modifiers={[disabled(!model.canSave), ...toolbarSymbol]}
									/>
								)}
							</ToolbarItem>
						</Toolbar.Content>
					</Toolbar>
				</NavigationStack>
			</Host>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
