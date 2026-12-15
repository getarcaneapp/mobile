import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import {
	SettingsSaveBar,
	settingsSaveBarHeight
} from '@/features/settings/shared/settings-save-bar';
import type { EnvironmentID } from '@/sdk/client/environment';
import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import {
	FormNumberField,
	FormPicker,
	FormSecureField,
	FormTextField
} from '@/ui/components/form-fields';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup } from '@/ui/material/list';

import { SwitchRow, TextButtonRow } from '@/features/settings/shared/android-material';
import { buildProviderOptions } from './build-settings';
import { useBuildEnvironment, useBuildSettings } from './use-build-settings';

function FormSection({
	title,
	icon,
	footer,
	children
}: {
	title?: string;
	icon?: string;
	footer?: string;
	children: ReactNode;
}) {
	return (
		<View>
			{title ? (
				<View
					accessibilityRole="header"
					style={{
						flexDirection: 'row',
						alignItems: 'center',
						gap: 8,
						paddingHorizontal: 16,
						paddingTop: 20,
						paddingBottom: 6
					}}
				>
					{icon ? <Icon name={icon} size={18} color={colors.secondaryLabel} /> : null}
					<Text style={[m3Type.titleSmall, { color: colors.secondaryLabel }]}>{title}</Text>
				</View>
			) : (
				<View style={{ height: 12 }} />
			)}
			<MaterialListGroup>{children}</MaterialListGroup>
			{footer ? (
				<Text
					style={[
						m3Type.bodySmall,
						{ color: colors.secondaryLabel, paddingHorizontal: 32, paddingTop: 6 }
					]}
				>
					{footer}
				</Text>
			) : null}
		</View>
	);
}

export function BuildSettingsScreen({ environmentID }: { environmentID?: EnvironmentID }) {
	const envID = useBuildEnvironment(environmentID);
	return <BuildForm key={envID} environmentID={envID} />;
}

function BuildForm({ environmentID }: { environmentID: EnvironmentID }) {
	const model = useBuildSettings(environmentID);
	const { form, manual } = model;
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen options={{ title: manual ? 'Build Image' : 'Builds' }} />
			<ScrollView
				key={manual ? 'manual' : 'settings'}
				pointerEvents={model.isSaving || model.isLoading ? 'none' : 'auto'}
				contentContainerStyle={{ paddingBottom: settingsSaveBarHeight + 16 }}
				keyboardShouldPersistTaps="handled"
				refreshControl={
					<RefreshControl
						enabled={!manual}
						refreshing={false}
						onRefresh={() => void model.loadSettings()}
						colors={[m3.primary as string]}
					/>
				}
			>
				{manual ? (
					<FormSection title="Build Workspace" icon="folder">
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
					</FormSection>
				) : (
					<FormSection
						title="Build Workspace"
						icon="folder"
						footer="Directory used for build workspaces."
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
					</FormSection>
				)}

				<FormSection
					title="Build Provider"
					icon="hammer"
					footer={manual ? undefined : 'Timeout is in seconds (60–14400).'}
				>
					<View
						pointerEvents={model.locked('buildProvider') ? 'none' : 'auto'}
						accessibilityState={{ disabled: model.locked('buildProvider') }}
						style={{ opacity: model.locked('buildProvider') ? 0.5 : 1 }}
					>
						<FormPicker
							title="Build Provider"
							selection={manual?.provider ?? form.buildProvider}
							onSelectionChange={model.setBuildProvider}
							options={buildProviderOptions}
						/>
					</View>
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
				</FormSection>

				{!manual && form.buildProvider === 'depot' ? (
					<FormSection title="Depot" icon="key">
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
					</FormSection>
				) : null}

				{model.showDefaults ? (
					<FormSection title={manual ? 'Build Options' : 'Manual Build Defaults'}>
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
							<SwitchRow
								title="Pull Base Images"
								value={manual?.pull ?? form.buildDefaultPull ?? false}
								onValueChange={model.setPull}
								disabled={model.locked('buildDefaultPull')}
							/>
						) : null}
						{manual || form.buildDefaultNoCache !== undefined ? (
							<SwitchRow
								title="No Cache"
								value={manual?.noCache ?? form.buildDefaultNoCache ?? false}
								onValueChange={model.setNoCache}
								disabled={model.locked('buildDefaultNoCache')}
							/>
						) : null}
					</FormSection>
				) : null}
				{manual ? (
					<FormSection>
						<TextButtonRow
							title={model.isSaving ? 'Building…' : 'Build Image'}
							onPress={model.build}
							disabled={!manual.contextDir.trim() || model.isSaving}
						/>
						<TextButtonRow title="Cancel" onPress={model.cancelBuild} disabled={model.isSaving} />
					</FormSection>
				) : model.canBuild ? (
					<FormSection>
						<TextButtonRow title="Build Image" onPress={model.startBuild} />
					</FormSection>
				) : null}
				{model.errorMessage !== undefined ? (
					<FormSection>
						<View
							accessibilityRole="alert"
							style={{
								flexDirection: 'row',
								alignItems: 'center',
								gap: 16,
								minHeight: 56,
								paddingHorizontal: 16,
								paddingVertical: 12
							}}
						>
							<Icon name="exclamationmark.triangle" size={22} color={m3.error} />
							<Text style={[m3Type.bodyLarge, { flex: 1, color: m3.error }]}>
								{model.errorMessage}
							</Text>
						</View>
					</FormSection>
				) : null}
			</ScrollView>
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
