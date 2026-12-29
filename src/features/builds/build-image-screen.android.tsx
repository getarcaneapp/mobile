import { Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { M3Section, SwitchRow, TextButtonRow } from '@/features/settings/shared/android-material';
import type { EnvironmentID } from '@/sdk/client/environment';
import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormPicker, FormTextField, FormValueRow } from '@/ui/components/form-fields';
import { m3Type } from '@/ui/components/type-scale';

import { buildProviderOptions, platformsPlaceholder } from './build-image';
import { useBuildEnvironment, useBuildImage, type BuildImageModel } from './use-build-image';
import type { ImagePushModel } from './use-image-push';

export function BuildImageScreen() {
	const { key, environmentID } = useBuildEnvironment();
	return <BuildForm key={key} environmentID={environmentID} />;
}

function BuildForm({ environmentID }: { environmentID: EnvironmentID }) {
	const model = useBuildImage(environmentID);
	const { draft, edit } = model;
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen options={{ title: 'Build Image' }} />
			<FormErrorLayout error={model.formError} action={model.errorAction}>
				<ScrollView
					pointerEvents={model.isLoading ? 'none' : 'auto'}
					contentContainerStyle={{ paddingBottom: 32 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section title="Build Workspace">
						<FormTextField
							title="Context Directory"
							placeholder="/builds/my-app"
							text={draft.contextDir}
							onChangeText={(contextDir) => edit({ contextDir })}
							autocapitalization="never"
							autocorrectionDisabled
							layout="stacked"
						/>
						{model.push ? null : (
							<FormTextField
								title="Tags"
								placeholder="my-app:latest"
								text={draft.tags}
								onChangeText={(tags) => edit({ tags })}
								autocapitalization="never"
								autocorrectionDisabled
								layout="stacked"
							/>
						)}
					</M3Section>
					<M3Section title="Build Options">
						<FormPicker
							title="Build Provider"
							selection={draft.provider}
							onSelectionChange={model.selectProvider}
							options={buildProviderOptions}
						/>
						<FormTextField
							title="Platforms"
							placeholder={platformsPlaceholder(draft)}
							text={draft.platforms}
							onChangeText={(platforms) => edit({ platforms })}
							autocapitalization="never"
							autocorrectionDisabled
							layout="stacked"
						/>
						<SwitchRow
							title="Pull Base Images"
							value={draft.pull}
							onValueChange={(pull) => edit({ pull })}
						/>
						<SwitchRow
							title="No Cache"
							value={draft.noCache}
							onValueChange={(noCache) => edit({ noCache })}
						/>
					</M3Section>
					{model.push ? <PushSection model={model} push={model.push} /> : null}
					<M3Section>
						<TextButtonRow
							title={model.push ? 'Build and Push Image' : 'Build Image'}
							onPress={model.build}
							disabled={!model.canBuild}
						/>
					</M3Section>
				</ScrollView>
			</FormErrorLayout>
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
		</View>
	);
}

function PushSection({ model, push }: { model: BuildImageModel; push: ImagePushModel }) {
	const { draft, edit } = model;
	const { blocker, destination, openRegistries } = push;
	if (!blocker && !destination && !push.isLoading) return null;
	return (
		<M3Section title="Push to Registry">
			{blocker ? (
				<Text
					style={[
						m3Type.bodyLarge,
						{ color: colors.secondaryLabel, paddingHorizontal: 16, paddingVertical: 16 }
					]}
				>
					{blocker}
				</Text>
			) : null}
			{openRegistries ? (
				<TextButtonRow title="Container Registries" onPress={openRegistries} />
			) : null}
			{push.isLoading ? <FormValueRow title="Registry" value="Loading…" /> : null}
			{destination ? (
				<>
					<FormPicker
						title="Registry"
						selection={destination.registryId}
						onSelectionChange={model.selectRegistry}
						options={destination.registryOptions}
					/>
					{destination.repositoryOptions ? (
						<FormPicker
							title="Repository"
							selection={destination.repository}
							onSelectionChange={(repository) => edit({ repository })}
							options={destination.repositoryOptions}
						/>
					) : (
						<FormTextField
							title="Repository"
							placeholder="my-app"
							text={destination.repository}
							onChangeText={(repository) => edit({ repository })}
							autocapitalization="never"
							autocorrectionDisabled
							layout="stacked"
						/>
					)}
					<FormTextField
						title="Tag"
						placeholder="latest"
						text={draft.pushTag}
						onChangeText={(pushTag) => edit({ pushTag })}
						autocapitalization="never"
						autocorrectionDisabled
						layout="stacked"
					/>
					{destination.reference ? (
						<FormValueRow title="Image" value={destination.reference} monospaced layout="stacked" />
					) : null}
				</>
			) : null}
		</M3Section>
	);
}
