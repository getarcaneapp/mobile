import { Host } from '@/ui/host';
import { List, Section } from '@expo/ui/swift-ui';
import { listStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { DetailRows } from '../shared/detail-rows';
import { federatedCredentialSections } from './federated-credential-sections';
import { useFederatedCredentialDetail } from './use-federated-credential-detail';

export function FederatedCredentialDetailScreen() {
	const credential = useFederatedCredentialDetail();
	if (!credential) return null;
	return (
		<>
			<Stack.Screen options={{ title: credential.name }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped')]}>
					{federatedCredentialSections(credential).map((section) => (
						<Section key={section.title} title={section.title}>
							<DetailRows rows={section.rows} />
						</Section>
					))}
				</List>
			</Host>
		</>
	);
}
