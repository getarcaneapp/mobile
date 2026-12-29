import { Host } from '@/ui/host';
import { ContentUnavailableView, HStack, List, Section, Text, VStack } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityHidden,
	font,
	foregroundStyle,
	frame,
	listStyle,
	padding,
	refreshable,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import type { OidcRoleMapping } from '@/sdk/models/role/OidcRoleMapping';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { ResourceCountSectionHeader } from '@/ui/components/labels';
import { RowIcon } from '@/ui/components/row-icon';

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
		<HStack
			spacing={12}
			modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' }), padding({ vertical: 2 })]}
		>
			<RowIcon
				systemImage={role ? roleSystemImage(role) : 'person.badge.key'}
				tint={role ? roleIconColor(role) : systemColors.indigo}
				size={30}
			/>
			<VStack alignment="leading" spacing={3}>
				<Text modifiers={[font({ textStyle: 'body', design: 'monospaced' }), textSelection(true)]}>
					{mapping.claimValue}
				</Text>
				<HStack spacing={4}>
					<Image
						systemName="arrow.right"
						modifiers={[
							font({ textStyle: 'caption2' }),
							foregroundStyle({ type: 'hierarchical', style: 'tertiary' }),
							accessibilityHidden(true)
						]}
					/>
					<Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' })]}>
						{role ? roleDisplayName(role) : mapping.roleId}
					</Text>
				</HStack>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{`${scope} · ${mappingSourceLabel(mapping.source)}`}
				</Text>
			</VStack>
		</HStack>
	);
}

export function OIDCRoleMappingsDestination() {
	const model = useOIDCRoleMappings();
	const { mappings } = model;

	let content;
	if (!model.canView) {
		content = (
			<ContentUnavailableView
				title="Admin Required"
				systemImage="lock.fill"
				description="Only global administrators can view OIDC role mappings."
			/>
		);
	} else if (model.isLoading && mappings.length === 0) {
		content = (
			<VStack modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity })]}>
				<ArcaneLoadingViewSwiftUI label="Loading mappings…" />
			</VStack>
		);
	} else if (model.errorMessage !== undefined && mappings.length === 0) {
		content = (
			<ContentUnavailableView
				title="Error"
				systemImage="exclamationmark.triangle"
				description={model.errorMessage}
			/>
		);
	} else if (mappings.length === 0) {
		content = (
			<ContentUnavailableView
				title="No Mappings"
				systemImage="person.badge.key"
				description="SSO claim values that grant a role at sign-in appear here."
			/>
		);
	} else {
		content = (
			<List modifiers={[listStyle('insetGrouped'), refreshable(model.load)]}>
				<Section
					header={<ResourceCountSectionHeader title="Mappings" loadedCount={mappings.length} />}
				>
					{mappings.map((mapping) => (
						<MappingRow key={mapping.id} model={model} mapping={mapping} />
					))}
				</Section>
			</List>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'OIDC Role Mappings' }} />
			<Host style={{ flex: 1 }}>{content}</Host>
		</>
	);
}
