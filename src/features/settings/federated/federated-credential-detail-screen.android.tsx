import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';

import { colors } from '@/theme/colors';

import { M3Section } from '../shared/android-material';
import { DetailRows } from '../shared/detail-rows';
import { federatedCredentialSections } from './federated-credential-sections';
import { useFederatedCredentialDetail } from './use-federated-credential-detail';

export function FederatedCredentialDetailScreen() {
	const credential = useFederatedCredentialDetail();
	if (!credential) return null;
	return (
		<>
			<Stack.Screen options={{ title: credential.name }} />
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 48 }}
			>
				{federatedCredentialSections(credential).map((section) => (
					<M3Section key={section.title} title={section.title}>
						<DetailRows rows={section.rows} />
					</M3Section>
				))}
			</ScrollView>
		</>
	);
}
