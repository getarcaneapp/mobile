import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';

import { AndroidToolbar } from '@/features/settings/shared/android-toolbar';
import { M3Section, SwitchRow } from '@/features/settings/shared/android-material';
import { colors } from '@/theme/colors';
import { FormErrorLayout } from '@/ui/components/form-error-layout';
import { FormPicker, FormSecureField, FormTextField } from '@/ui/components/form-fields';

import { useDynamicForm, type DynamicFormModel } from './use-dynamic-form';
import { choiceOptions, type BackendFormField } from './dynamic-resource';

function FieldView({ model, field }: { model: DynamicFormModel; field: BackendFormField }) {
	const text = model.value(field.id);
	const onChangeText = (value: string) => model.setValue(field.id, value);
	switch (field.type.kind) {
		case 'toggle':
			return (
				<SwitchRow
					title={field.label}
					value={model.toggle(field.id)}
					onValueChange={(isOn) => model.setToggle(field.id, isOn)}
				/>
			);
		case 'choice':
			return (
				<FormPicker
					title={field.label}
					selection={text}
					onSelectionChange={onChangeText}
					options={choiceOptions(field.type)}
				/>
			);
		case 'secure':
			return (
				<FormSecureField
					title={field.label}
					placeholder={model.placeholder(field, field.required ? 'Required' : 'Optional')}
					text={text}
					onChangeText={onChangeText}
				/>
			);
		case 'multiline':
			return (
				<FormTextField
					title={field.label}
					placeholder={model.placeholder(field, field.required ? 'Required' : 'Optional')}
					text={text}
					onChangeText={onChangeText}
					autocapitalization="never"
					autocorrectionDisabled
					axis="vertical"
					lineLimit={{ min: 5, max: 12 }}
				/>
			);
		case 'number':
			return (
				<FormTextField
					title={field.label}
					placeholder={field.placeholder === '' ? '0' : field.placeholder}
					text={text}
					onChangeText={onChangeText}
					keyboardType="numeric"
					autocapitalization="never"
					autocorrectionDisabled
				/>
			);
		case 'text':
			return (
				<FormTextField
					title={field.label}
					placeholder={model.placeholder(field, field.required ? 'Required' : 'Optional')}
					text={text}
					onChangeText={onChangeText}
					autocapitalization="never"
					autocorrectionDisabled
				/>
			);
	}
}

export function DynamicFormScreen() {
	const model = useDynamicForm();
	return (
		<>
			<Stack.Screen options={{ title: model.title }} />
			<AndroidToolbar
				items={[
					model.isSaving
						? { kind: 'spinner', id: 'save', label: 'Saving...' }
						: {
								kind: 'button',
								id: 'save',
								icon: 'checkmark',
								label: 'Save',
								disabled: model.saveDisabled,
								onPress: () => void model.save()
							}
				]}
			/>
			<FormErrorLayout error={model.formError}>
				<ScrollView
					style={{ backgroundColor: colors.systemGroupedBackground }}
					contentContainerStyle={{ paddingBottom: 48 }}
					keyboardShouldPersistTaps="handled"
				>
					<M3Section>
						{model.fields.map((field) => (
							<FieldView key={field.id} model={model} field={field} />
						))}
					</M3Section>
				</ScrollView>
			</FormErrorLayout>
		</>
	);
}
