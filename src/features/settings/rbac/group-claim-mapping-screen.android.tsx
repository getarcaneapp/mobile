import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';

import { colors } from '@/theme/colors';
import { FormTextField } from '@/ui/components/form-fields';

import { M3Section } from '../shared/android-material';
import { AndroidToolbar } from '../shared/android-toolbar';
import { FormErrorSection } from '../shared/form-error-section';

import { useGroupClaimMapping } from './use-group-claim-mapping';

export function GroupClaimMappingScreen() {
	const model = useGroupClaimMapping();
	return (
		<>
			<Stack.Screen options={{ title: 'Claim Mapping' }} />
			<AndroidToolbar
				items={[
					{
						kind: 'button',
						id: 'add',
						icon: 'checkmark',
						label: 'Add',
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
				<M3Section
					title="Group Claim"
					footer="Users whose OIDC or LDAP groups include this value join the group at sign-in."
				>
					<FormTextField
						title="Claim Value"
						placeholder="platform-eng"
						text={model.claimValue}
						onChangeText={model.setClaimValue}
						autocapitalization="never"
						autocorrectionDisabled
					/>
				</M3Section>
				<FormErrorSection message={model.errorMessage} />
			</ScrollView>
		</>
	);
}
