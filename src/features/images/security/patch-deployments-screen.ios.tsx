import { Host } from '@/ui/host';
import {
	Button,
	ContentUnavailableView,
	HStack,
	Label,
	List,
	Menu,
	ProgressView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	font,
	foregroundStyle,
	listStyle,
	padding,
	refreshable,
	scaleEffect
} from '@expo/ui/swift-ui/modifiers';
import { Stack, useLocalSearchParams } from 'expo-router';

import type { PatchDeployment } from '@/sdk/models/updater/PatchDeployment';
import { systemColors } from '@/theme/colors';
import { ArcaneLoadingViewSwiftUI } from '@/ui/components/arcane-loading-view-swiftui';
import { DestructiveLabel } from '@/ui/components/labels';
import { stableItemKey } from '@/ui/components/stable-sectioned-list.types';
import { Image } from '@/ui/components/swiftui-image';

import {
	patchDecisionTitle,
	patchDeploymentSubtitle,
	usePatchDeployments,
	type PatchDeploymentsModel
} from './use-patch-deployments';

function DeploymentActions({
	model,
	deployment
}: {
	model: PatchDeploymentsModel;
	deployment: PatchDeployment;
}) {
	if (model.busyID === deployment.id) return <ProgressView modifiers={[scaleEffect(0.8)]} />;
	const decisions = model.decisions(deployment);
	if (decisions.length === 0) return null;
	return (
		<Menu
			label={<Image systemName="ellipsis.circle" />}
			modifiers={[accessibilityLabel(`Actions for ${deployment.workload}`)]}
		>
			{decisions.map((decision) =>
				decision === 'approve' ? (
					<Button key={decision} onPress={() => model.confirm(deployment, decision)}>
						<Label title={patchDecisionTitle[decision]} systemImage="checkmark.circle" />
					</Button>
				) : (
					<Button
						key={decision}
						role="destructive"
						onPress={() => model.confirm(deployment, decision)}
					>
						<DestructiveLabel text={patchDecisionTitle[decision]} />
					</Button>
				)
			)}
		</Menu>
	);
}

function DeploymentRow({
	model,
	deployment
}: {
	model: PatchDeploymentsModel;
	deployment: PatchDeployment;
}) {
	return (
		<HStack alignment="firstTextBaseline" modifiers={[padding({ vertical: 4 })]}>
			<VStack alignment="leading" spacing={2}>
				<Text>{deployment.workload}</Text>
				<Text
					modifiers={[
						font({ textStyle: 'caption' }),
						foregroundStyle(
							deployment.status === 'pending'
								? systemColors.orange
								: { type: 'hierarchical', style: 'secondary' }
						)
					]}
				>
					{patchDeploymentSubtitle(deployment)}
				</Text>
			</VStack>
			<Spacer />
			<DeploymentActions model={model} deployment={deployment} />
		</HStack>
	);
}

export function PatchDeploymentsScreen() {
	const { envID = '0' } = useLocalSearchParams<{ envID?: string }>();
	const model = usePatchDeployments(envID);
	return (
		<>
			<Stack.Screen options={{ title: 'Patch Deployments', headerLargeTitleEnabled: false }} />
			<Host style={{ flex: 1 }}>
				<List modifiers={[listStyle('insetGrouped'), refreshable(model.refresh)]}>
					{model.errorMessage !== undefined ? (
						<Text modifiers={[foregroundStyle(systemColors.red)]}>{model.errorMessage}</Text>
					) : null}
					{model.deployments.length > 0 ? (
						<Section>
							<List.ForEach
								data={model.deployments}
								keyExtractor={stableItemKey}
								estimatedItemSize={56}
							>
								{({ item }) => <DeploymentRow model={model} deployment={item} />}
							</List.ForEach>
						</Section>
					) : model.isLoaded && model.errorMessage === undefined ? (
						<ContentUnavailableView title="No Patch Deployments" systemImage="shield" />
					) : null}
					{!model.isLoaded && model.errorMessage === undefined ? (
						<ArcaneLoadingViewSwiftUI fillsWidth />
					) : null}
				</List>
			</Host>
		</>
	);
}
