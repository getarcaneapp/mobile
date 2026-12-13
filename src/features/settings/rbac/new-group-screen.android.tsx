import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';

import { colors } from '@/theme/colors';
import { FormTextField } from '@/ui/components/form-fields';

import { M3Section } from '../shared/android-material';
import { AndroidToolbar } from '../shared/android-toolbar';
import { FormErrorSection } from '../shared/form-error-section';

import { useNewGroup } from './use-new-group';

export function NewGroupScreen() {
	const model = useNewGroup();
	return (
		<>
			<Stack.Screen options={{ title: 'New Group' }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'create',
						icon: 'checkmark',
						label: 'Create',
						disabled: !model.canSave,
						onPress: model.save
					}
				]}
			/>
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 32 }}
				keyboardShouldPersistTaps="handled"
			>
				<M3Section title="Group">
					<FormTextField
						title="Name"
						placeholder="Platform Team"
						text={model.name}
						onChangeText={model.setName}
						autocapitalization="words"
					/>
					<FormTextField
						title="Description"
						placeholder="Optional"
						text={model.description}
						onChangeText={model.setDescription}
						axis="vertical"
						lineLimit={{ min: 2, max: 4 }}
					/>
				</M3Section>
				<FormErrorSection message={model.errorMessage} />
			</ScrollView>
		</>
	);
}
