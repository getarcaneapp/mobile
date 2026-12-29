import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { M3Section, SwitchRow, TextButtonRow } from '@/features/settings/shared/android-material';
import type { EnvironmentID } from '@/sdk/client/environment';
import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';

import { buildProviderOptions } from './build-image';
import { useBuildEnvironment, useBuildImage } from './use-build-image';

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
						<FormTextField
							title="Tags"
							placeholder="my-app:latest"
							text={draft.tags}
							onChangeText={(tags) => edit({ tags })}
							autocapitalization="never"
							autocorrectionDisabled
							layout="stacked"
						/>
					</M3Section>
					<M3Section title="Build Options">
						<FormPicker
							title="Build Provider"
							selection={draft.provider}
							onSelectionChange={(provider) => edit({ provider })}
							options={buildProviderOptions}
						/>
						<FormTextField
							title="Platforms"
							placeholder="linux/amd64, linux/arm64"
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
					<M3Section>
						<TextButtonRow title="Build Image" onPress={model.build} disabled={!model.canBuild} />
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
