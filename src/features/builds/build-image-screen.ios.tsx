import { Button, Form, Section, Toggle } from '@expo/ui/swift-ui';
import { disabled } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import type { EnvironmentID } from '@/sdk/client/environment';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormPicker, FormTextField } from '@/ui/components/form-fields';
import { Host } from '@/ui/host';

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
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: 'Build Image', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<FormErrorLayout error={model.formError} action={model.errorAction}>
					<Form modifiers={[disabled(model.isLoading)]}>
						<Section title="Build Workspace">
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
						</Section>
						<Section title="Build Options">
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
							<Toggle
								label="Pull Base Images"
								isOn={draft.pull}
								onIsOnChange={(pull) => edit({ pull })}
							/>
							<Toggle
								label="No Cache"
								isOn={draft.noCache}
								onIsOnChange={(noCache) => edit({ noCache })}
							/>
						</Section>
						<Section>
							<Button
								label="Build Image"
								onPress={model.build}
								modifiers={[disabled(!model.canBuild)]}
							/>
						</Section>
					</Form>
				</FormErrorLayout>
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
		</View>
	);
}
