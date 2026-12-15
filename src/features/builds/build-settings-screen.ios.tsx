import { Host } from '@/ui/host';
import { Button, Form, Label, Section, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { disabled, foregroundStyle, refreshable } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import {
	SettingsSaveBar,
	SettingsSaveBarSpacer
} from '@/features/settings/shared/settings-save-bar';
import type { EnvironmentID } from '@/sdk/client/environment';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import {
	FormNumberField,
	FormPicker,
	FormSecureField,
	FormTextField
} from '@/ui/components/form-fields';

import { buildProviderOptions } from './build-settings';
import { useBuildEnvironment, useBuildSettings } from './use-build-settings';

export function BuildSettingsScreen({ environmentID }: { environmentID?: EnvironmentID }) {
	const envID = useBuildEnvironment(environmentID);
	return <BuildForm key={envID} environmentID={envID} />;
}

function BuildForm({ environmentID }: { environmentID: EnvironmentID }) {
	const model = useBuildSettings(environmentID);
	const { form, manual } = model;
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen
				options={{ title: manual ? 'Build Image' : 'Builds', headerLargeTitleEnabled: false }}
			/>
			<Host style={{ flex: 1 }}>
				<Form
					key={manual ? 'manual' : 'settings'}
					modifiers={[
						disabled(model.isSaving || model.isLoading),
						...(!manual ? [refreshable(model.loadSettings)] : [])
					]}
				>
					{manual ? (
						<Section title="Build Workspace">
							<FormTextField
								title="Context Directory"
								placeholder="/builds/my-app"
								text={manual.contextDir}
								onChangeText={(contextDir) => model.editBuild({ contextDir })}
								autocapitalization="never"
								autocorrectionDisabled
								layout="stacked"
							/>
							<FormTextField
								title="Tags"
								placeholder="my-app:latest"
								text={manual.tags}
								onChangeText={(tags) => model.editBuild({ tags })}
								autocapitalization="never"
								autocorrectionDisabled
								layout="stacked"
							/>
						</Section>
					) : (
						<Section
							header={<Label title="Build Workspace" systemImage="folder" />}
							footer={<Text>Directory used for build workspaces.</Text>}
						>
							<FormTextField
								title="Builds Directory"
								placeholder="/path/to/builds"
								text={form.buildsDirectory}
								disabled={model.locked('buildsDirectory')}
								onChangeText={model.setBuildsDirectory}
								autocapitalization="never"
								autocorrectionDisabled
								monospaced
								layout="stacked"
							/>
						</Section>
					)}

					<Section
						header={<Label title="Build Provider" systemImage="hammer" />}
						footer={manual ? undefined : <Text>Timeout is in seconds (60–14400).</Text>}
					>
						<VStack modifiers={[disabled(model.locked('buildProvider'))]}>
							<FormPicker
								title="Build Provider"
								selection={manual?.provider ?? form.buildProvider}
								onSelectionChange={model.setBuildProvider}
								options={buildProviderOptions}
							/>
						</VStack>
						{!manual ? (
							<FormNumberField
								title="Build Timeout"
								placeholder="1800"
								text={form.buildTimeout}
								disabled={model.locked('buildTimeout')}
								onChangeText={model.setBuildTimeout}
								minValue={60}
								maxValue={14400}
							/>
						) : null}
					</Section>

					{!manual && form.buildProvider === 'depot' ? (
						<Section header={<Label title="Depot" systemImage="key" />}>
							<FormTextField
								title="Project ID"
								placeholder="Depot project ID"
								text={form.depotProjectId}
								disabled={model.locked('depotProjectId')}
								onChangeText={model.setDepotProjectId}
								autocapitalization="never"
								autocorrectionDisabled
							/>
							<FormSecureField
								title="Depot Token"
								placeholder="Required for Depot builds"
								text={form.depotToken}
								disabled={model.locked('depotToken')}
								onChangeText={model.setDepotToken}
							/>
						</Section>
					) : null}

					{model.showDefaults ? (
						<Section title={manual ? 'Build Options' : 'Manual Build Defaults'}>
							{manual || form.buildDefaultPlatforms !== undefined ? (
								<FormTextField
									title="Platforms"
									placeholder="linux/amd64, linux/arm64"
									text={manual?.platforms ?? form.buildDefaultPlatforms ?? ''}
									onChangeText={model.setPlatforms}
									disabled={model.locked('buildDefaultPlatforms')}
									autocapitalization="never"
									autocorrectionDisabled
									layout="stacked"
								/>
							) : null}
							{manual || form.buildDefaultPull !== undefined ? (
								<Toggle
									label="Pull Base Images"
									isOn={manual?.pull ?? form.buildDefaultPull ?? false}
									onIsOnChange={model.setPull}
									modifiers={[disabled(model.locked('buildDefaultPull'))]}
								/>
							) : null}
							{manual || form.buildDefaultNoCache !== undefined ? (
								<Toggle
									label="No Cache"
									isOn={manual?.noCache ?? form.buildDefaultNoCache ?? false}
									onIsOnChange={model.setNoCache}
									modifiers={[disabled(model.locked('buildDefaultNoCache'))]}
								/>
							) : null}
						</Section>
					) : null}
					{manual ? (
						<Section>
							<Button
								label={model.isSaving ? 'Building…' : 'Build Image'}
								onPress={model.build}
								modifiers={[disabled(!manual.contextDir.trim())]}
							/>
							<Button label="Cancel" role="cancel" onPress={model.cancelBuild} />
						</Section>
					) : model.canBuild ? (
						<Section>
							<Button label="Build Image" systemImage="hammer" onPress={model.startBuild} />
						</Section>
					) : null}
					{model.errorMessage !== undefined ? (
						<Section>
							<Label
								title={model.errorMessage}
								systemImage="exclamationmark.triangle"
								modifiers={[foregroundStyle(systemColors.red)]}
							/>
						</Section>
					) : null}

					<SettingsSaveBarSpacer />
				</Form>
			</Host>
			{model.isLoading ? (
				<View
					pointerEvents="none"
					style={{
						position: 'absolute',
						top: 0,
						left: 0,
						right: 0,
						bottom: 0,
						alignItems: 'center',
						justifyContent: 'center'
					}}
				>
					<ArcaneLoadingView label="Loading…" />
				</View>
			) : null}
			<SettingsSaveBar
				hasChanges={model.hasChanges}
				isSaving={model.isSaving}
				isInteractionDisabled={model.isLoading}
				onSave={model.save}
				onRevert={model.revertChanges}
			/>
		</View>
	);
}
