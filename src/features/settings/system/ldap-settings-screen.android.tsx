import { Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { colors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';

import { CenteredMessage, M3Section, TextButtonRow } from '../shared/android-material';
import { DetailRows } from '../shared/detail-rows';

import { useLdapSettings } from './use-ldap-settings';

export function LdapSettingsScreen() {
	const model = useLdapSettings();
	const { configuration } = model;

	let content;
	if (model.isUnsupported) {
		content = (
			<CenteredMessage
				icon="server.rack"
				title="LDAP Unavailable"
				message="This server doesn't support LDAP."
			/>
		);
	} else if (configuration) {
		content = (
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 24 }}
			>
				<M3Section>
					<DetailRows rows={configuration.status} />
					{model.canSync ? (
						<TextButtonRow
							title={model.isSyncing ? 'Syncing…' : 'Sync Now'}
							onPress={model.syncNow}
							disabled={model.isSyncing}
						/>
					) : null}
				</M3Section>
				{configuration.sections.map((section) => (
					<M3Section key={section.title} title={section.title}>
						<DetailRows rows={section.rows} />
					</M3Section>
				))}
			</ScrollView>
		);
	} else if (model.errorMessage !== undefined) {
		content = (
			<CenteredMessage
				icon="exclamationmark.triangle"
				title="Couldn't Load LDAP Settings"
				message={model.errorMessage}
				action={{ title: 'Try Again', onPress: model.reload }}
			/>
		);
	} else {
		content = (
			<View
				style={{
					flex: 1,
					alignItems: 'center',
					justifyContent: 'center',
					backgroundColor: colors.systemGroupedBackground
				}}
			>
				<ArcaneLoadingView label="Loading…" />
			</View>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'LDAP' }} />
			{content}
		</>
	);
}
