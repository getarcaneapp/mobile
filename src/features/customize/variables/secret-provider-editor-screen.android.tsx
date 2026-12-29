import { Stack } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { pluralCount } from '@/core/plural';
import {
	CenteredMessage,
	M3Section,
	SwitchRow,
	TextButtonRow
} from '@/features/settings/shared/android-material';
import { AndroidToolbar } from '@/features/settings/shared/android-toolbar';
import { colors, systemColors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormPicker, FormSecureField, FormTextField } from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import { testedKeysPreview } from './secret-providers-logic';
import {
	useSecretProviderEditor,
	type ProviderFieldModel,
	type SecretProviderEditorModel
} from './use-secret-provider-editor';

function ErrorText({ message }: { message: string | undefined }) {
	if (message === undefined) return null;
	return (
		<Text
			style={[
				m3Type.bodySmall,
				{ color: systemColors.red, paddingHorizontal: 16, paddingBottom: 8 }
			]}
		>
			{message}
		</Text>
	);
}

function StatusLine({ icon, color, text }: { icon: string; color: string; text: string }) {
	return (
		<View
			accessible
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 12,
				paddingHorizontal: 16,
				paddingVertical: 10
			}}
		>
			<Icon name={icon} size={20} color={color} />
			<Text style={[m3Type.bodyMedium, { color, flex: 1 }]}>{text}</Text>
		</View>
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
					<SwitchRow
						title="Clear saved value"
						value={item.isCleared}
						onValueChange={(isOn) => model.setCredentialCleared(field.key, isOn)}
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
		<M3Section
			footer={
				test.kind === 'passed' && test.result.skippedKeyCount > 0
					? `${pluralCount(test.result.skippedKeyCount, 'key')} skipped because they are not valid variable names.`
					: undefined
			}
		>
			<View style={{ flexDirection: 'row', alignItems: 'center' }}>
				<View style={{ flex: 1 }}>
					<TextButtonRow
						title="Test connection"
						disabled={test.kind === 'running'}
						onPress={model.runTest}
					/>
				</View>
				{test.kind === 'running' ? (
					<ActivityIndicator color={m3.primary} style={{ marginRight: 16 }} />
				) : null}
			</View>
			{test.kind === 'failed' ? (
				<StatusLine icon="xmark.octagon.fill" color={systemColors.red} text={test.message} />
			) : null}
			{test.kind === 'passed' ? (
				<>
					<StatusLine
						icon="checkmark.circle.fill"
						color={systemColors.green}
						text={`${pluralCount(test.result.keyCount, 'key')} found`}
					/>
					{test.result.keys.length > 0 ? (
						<Text
							style={[
								m3Type.bodySmall,
								{
									color: colors.secondaryLabel,
									fontFamily: monoFamily,
									paddingHorizontal: 16,
									paddingBottom: 12
								}
							]}
						>
							{testedKeysPreview(test.result.keys)}
						</Text>
					) : null}
				</>
			) : null}
		</M3Section>
	);
}

export function SecretProviderEditorScreen() {
	const model = useSecretProviderEditor();
	const { draft } = model;
	return (
		<>
			<Stack.Screen options={{ title: model.title, gestureEnabled: !model.isSaving }} />
			<AndroidToolbar
				items={[
					model.isSaving
						? { kind: 'spinner', id: 'save', label: 'Saving' }
						: {
								kind: 'button',
								id: 'save',
								icon: 'checkmark',
								label: 'Save',
								disabled: !model.canSave,
								onPress: model.save
							}
				]}
			/>
			<FormErrorLayout error={model.formError}>
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ paddingBottom: 48 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section title="Provider" footer={model.presetDescription}>
						<FormTextField
							title="Name"
							placeholder="Production vault"
							text={draft.name}
							onChangeText={model.setName}
							autocorrectionDisabled
						/>
						<ErrorText message={model.errors.name} />
						{model.presetsLoading ? (
							<View style={{ padding: 16, alignItems: 'flex-start' }}>
								<ActivityIndicator color={m3.primary} />
							</View>
						) : (
							<FormPicker
								title="Preset"
								selection={model.choice}
								onSelectionChange={model.setChoice}
								options={model.choiceOptions}
							/>
						)}
						<ErrorText message={model.presetsError} />
					</M3Section>

					{model.isCustom ? (
						<M3Section title="Definition">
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
						</M3Section>
					) : model.definitionError !== undefined ? (
						<M3Section>
							<ErrorText message={model.definitionError} />
						</M3Section>
					) : null}

					{model.visibleFields.length > 0 ? (
						<M3Section title="Connection">
							{model.visibleFields.map((item) => (
								<DefinitionField key={item.id} model={model} item={item} />
							))}
						</M3Section>
					) : null}

					<M3Section title="Keys">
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
							title="Key prefix"
							placeholder="APP_"
							text={draft.keyPrefix}
							onChangeText={model.setKeyPrefix}
							autocapitalization="characters"
							autocorrectionDisabled
							monospaced
							helper="Added to the start of every fetched key."
						/>
					</M3Section>

					<M3Section>
						<SwitchRow title="Enabled" value={draft.enabled} onValueChange={model.setEnabled} />
						<SwitchRow
							title="Inject into all containers"
							value={draft.injectIntoContainers}
							onValueChange={model.setInjectIntoContainers}
						/>
					</M3Section>

					<M3Section title="Scope">
						<SwitchRow
							title="All agents"
							value={draft.allEnvironments}
							onValueChange={model.setAllEnvironments}
						/>
						{!draft.allEnvironments ? (
							model.environmentOptions.length === 0 ? (
								<View style={{ minHeight: 160 }}>
									<CenteredMessage
										icon="server.rack"
										title="No Agents Available"
										message="Load agents or choose All agents."
									/>
								</View>
							) : (
								model.environmentOptions.map((environment) => (
									<SwitchRow
										key={environment.id}
										title={environment.name}
										value={model.isEnvironmentSelected(environment.id)}
										onValueChange={(isOn) => model.setEnvironmentSelected(environment.id, isOn)}
									/>
								))
							)
						) : null}
						<ErrorText message={model.errors.scope} />
					</M3Section>

					<TestSection model={model} />
				</ScrollView>
			</FormErrorLayout>
		</>
	);
}
