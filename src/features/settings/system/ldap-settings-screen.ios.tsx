import { Button, ContentUnavailableView, List, Section, VStack } from '@expo/ui/swift-ui';
import { disabled, frame, listStyle } from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { Host } from '@/ui/host';

import { ContentUnavailableWithActions } from '../shared/content-unavailable-actions';
import { DetailRows } from '../shared/detail-rows';

import { useLdapSettings } from './use-ldap-settings';

export function LdapSettingsScreen() {
	const model = useLdapSettings();
	const { configuration } = model;

	let content;
	if (model.isUnsupported) {
		content = (
			<ContentUnavailableView
				title="LDAP Unavailable"
				systemImage="server.rack"
				description="This server doesn't support LDAP."
			/>
		);
	} else if (configuration) {
		content = (
			<List modifiers={[listStyle('insetGrouped')]}>
				<Section>
					<DetailRows rows={configuration.status} />
					{model.canSync ? (
						<Button
							label={model.isSyncing ? 'Syncing…' : 'Sync Now'}
							systemImage="arrow.triangle.2.circlepath"
							onPress={model.syncNow}
							modifiers={[disabled(model.isSyncing)]}
						/>
					) : null}
				</Section>
				{configuration.sections.map((section) => (
					<Section key={section.title} title={section.title}>
						<DetailRows rows={section.rows} />
					</Section>
				))}
			</List>
		);
	} else if (model.errorMessage !== undefined) {
		content = (
			<ContentUnavailableWithActions
				title="Couldn't Load LDAP Settings"
				systemImage="exclamationmark.triangle"
				description={model.errorMessage}
				actions={[{ title: 'Try Again', onPress: model.reload }]}
			/>
		);
	} else {
		content = (
			<VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
				<ArcaneLoadingViewSwiftUI label="Loading…" />
			</VStack>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'LDAP', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>{content}</Host>
		</>
	);
}
