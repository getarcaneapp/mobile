import { Host } from '@/ui/host';
import { Form, Label, Section, Text, Toggle } from '@expo/ui/swift-ui';
import { refreshable } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';
import { View } from 'react-native';

import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { FormNumberField } from '@/ui/components/form-fields';

import { FormErrorSection } from '../shared/form-error-section';
import { DiscardChangesRow, SaveToolbar } from '../shared/save-toolbar';

import { useUserSettings } from './use-user-settings';

export function UserSettingsScreen() {
	const model = useUserSettings();
	const action = {
		hasChanges: model.hasChanges,
		isSaving: model.isSaving,
		isInteractionDisabled: model.isLoading
	};
	return (
		<View style={{ flex: 1 }}>
			<Stack.Screen options={{ title: 'User Settings', headerLargeTitleEnabled: false }} />
			<SaveToolbar {...action} onSave={model.save} />
			<Host style={{ flex: 1 }}>
				<Form modifiers={[refreshable(model.load)]}>
					<Section
						header={<Label title="User Avatars" systemImage="person.crop.circle" />}
						footer={
							<Text>
								Gravatar supplies a profile picture when a user has no uploaded avatar. These
								settings are stored on the Arcane manager.
							</Text>
						}
					>
						<Toggle
							label="Enable Gravatar"
							isOn={model.enableGravatar}
							onIsOnChange={model.setEnableGravatar}
						/>
						{model.supportsAvatarUploadLimit ? (
							<FormNumberField
								title="Maximum Upload Size"
								placeholder="2"
								text={model.avatarMaxUploadSizeMb}
								onChangeText={model.setAvatarMaxUploadSizeMb}
								minValue={1}
								maxValue={50}
								helper="Megabytes (1–50)"
							/>
						) : null}
						<DiscardChangesRow {...action} onDiscard={model.revertChanges} />
					</Section>
					<FormErrorSection message={model.errorMessage} />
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
		</View>
	);
}
