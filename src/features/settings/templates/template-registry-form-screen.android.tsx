import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormTextField } from '@/ui/components/form-fields';
import { ToastHost } from '@/ui/toast';

import { M3Section, SwitchRow } from '../shared/android-material';
import { AndroidSaveToolbar } from '../shared/android-save-toolbar';
import { AndroidToolbar } from '../shared/android-toolbar';

import { useTemplateRegistryForm } from './use-template-registry-form';

export function TemplateRegistryFormScreen() {
	const model = useTemplateRegistryForm();
	const { draft, update } = model;

	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			<Stack.Screen options={{ title: model.title }} />
			<AndroidToolbar
				placement="left"
				items={[
					{ kind: 'button', id: 'cancel', icon: 'xmark', label: 'Cancel', onPress: model.cancel }
				]}
			/>
			<AndroidSaveToolbar
				title={model.saveTitle}
				hasChanges={model.hasChanges}
				isSaving={model.isLoading}
				canSave={model.canSave}
				alwaysVisible
				onSave={model.save}
			/>
			<FormErrorLayout error={model.formError}>
				<ScrollView
					contentContainerStyle={{ paddingBottom: 48 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section title="Template Registry">
						<FormTextField
							title="Name"
							placeholder="Company templates"
							text={draft.name}
							onChangeText={(name) => update({ name })}
						/>
						<FormTextField
							title="URL"
							placeholder="https://example.com/templates.json"
							text={draft.url}
							onChangeText={(url) => update({ url })}
							keyboardType="url"
							textContentType="URL"
							autocapitalization="never"
							autocorrectionDisabled
						/>
						<FormTextField
							title="Description"
							placeholder="Optional"
							text={draft.description}
							onChangeText={(description) => update({ description })}
							axis="vertical"
							lineLimit={{ min: 2, max: 4 }}
						/>
						<SwitchRow
							title="Enabled"
							value={draft.enabled}
							onValueChange={(enabled) => update({ enabled })}
						/>
					</M3Section>
				</ScrollView>
			</FormErrorLayout>
			<ToastHost reservesTabBarSpace={false} />
		</View>
	);
}
