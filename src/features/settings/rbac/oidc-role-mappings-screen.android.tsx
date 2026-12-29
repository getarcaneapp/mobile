import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import type { OidcRoleMapping } from '@/sdk/models/role/OidcRoleMapping';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { ResourceCountSectionHeader } from '@/ui/components/labels';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';
import { MaterialListGroup } from '@/ui/material/list';

import { CenteredMessage } from '../shared/android-material';

import { displayScopeLabel, roleDisplayName, roleIconColor, roleSystemImage } from './rbac-models';
import { mappingSourceLabel } from './rbac-scope';
import { useOIDCRoleMappings, type OIDCRoleMappingsModel } from './use-oidc-role-mappings';

function MappingRow({
	model,
	mapping
}: {
	model: OIDCRoleMappingsModel;
	mapping: OidcRoleMapping;
}) {
	const role = model.roleFor(mapping);
	const scope = displayScopeLabel(mapping.environmentId, model.availableEnvironments);
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 16,
				minHeight: 64,
				paddingHorizontal: 16,
				paddingVertical: 10
			}}
		>
			<RowIcon
				systemImage={role ? roleSystemImage(role) : 'person.badge.key'}
				tint={role ? roleIconColor(role) : systemColors.indigo}
				size={30}
			/>
			<View style={{ flex: 1, gap: 2 }}>
				<Text
					selectable
					style={[m3Type.bodyLarge, { color: colors.label, fontFamily: monoFamily }]}
				>
					{mapping.claimValue}
				</Text>
				<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
					<Icon name="arrow.right" size={14} color={colors.tertiaryLabel} />
					<Text style={[m3Type.titleSmall, { color: colors.label, flexShrink: 1 }]}>
						{role ? roleDisplayName(role) : mapping.roleId}
					</Text>
				</View>
				<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>
					{`${scope} · ${mappingSourceLabel(mapping.source)}`}
				</Text>
			</View>
		</View>
	);
}

export function OIDCRoleMappingsDestination() {
	const model = useOIDCRoleMappings();
	const [refreshing, setRefreshing] = useState(false);
	const { mappings } = model;

	let content;
	if (!model.canView) {
		content = (
			<CenteredMessage
				icon="lock.fill"
				title="Admin Required"
				message="Only global administrators can view OIDC role mappings."
			/>
		);
	} else if (model.isLoading && mappings.length === 0) {
		content = (
			<View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
				<ArcaneLoadingView label="Loading mappings…" />
			</View>
		);
	} else if (model.errorMessage !== undefined && mappings.length === 0) {
		content = (
			<CenteredMessage icon="exclamationmark.triangle" title="Error" message={model.errorMessage} />
		);
	} else if (mappings.length === 0) {
		content = (
			<CenteredMessage
				icon="person.badge.key"
				title="No Mappings"
				message="SSO claim values that grant a role at sign-in appear here."
			/>
		);
	} else {
		content = (
			<>
				<ResourceCountSectionHeader title="Mappings" loadedCount={mappings.length} />
				<MaterialListGroup>
					{mappings.map((mapping, index) => (
						<View key={mapping.id}>
							{index > 0 ? (
								<View style={{ height: 0.5, marginLeft: 62, backgroundColor: colors.separator }} />
							) : null}
							<MappingRow model={model} mapping={mapping} />
						</View>
					))}
				</MaterialListGroup>
			</>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'OIDC Role Mappings' }} />
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ flexGrow: 1, paddingBottom: 32 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						colors={[m3.primary as string]}
						onRefresh={() => {
							setRefreshing(true);
							void model.load().finally(() => setRefreshing(false));
						}}
					/>
				}
			>
				{content}
			</ScrollView>
		</>
	);
}
