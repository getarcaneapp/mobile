import { Host } from '@/ui/host';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { HStack, Label, List, Section, Text, VStack } from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityHidden,
	font,
	foregroundStyle,
	frame,
	listStyle,
	refreshable,
	scrollEdgeEffectStyle,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import { Stack } from 'expo-router';

import type { EnvironmentID } from '@/sdk/client/environment';
import { useAccentColor } from '@/theme/accent';
import { systemColors } from '@/theme/colors';
import { ErrorBanner } from '@/ui/components/error-banner';
import { ResourceListContainer } from '@/ui/components/paginated-list';

import { LinkRow } from '@/features/containers/container-sections';

import { shortID, swarmDate } from './swarm-common';
import { useSwarmNavigation } from './swarm-routes';
import { useSwarmHub } from './use-swarm';

export function SwarmScreen({
	environmentID,
	environmentName
}: {
	environmentID: EnvironmentID;
	environmentName: string;
}) {
	const hub = useSwarmHub(environmentID);
	const swarm = useSwarmNavigation();
	const accent = useAccentColor();
	const { info } = hub;

	let content;
	if (hub.isActive === true) {
		content = (
			<List
				modifiers={[
					listStyle('insetGrouped'),
					scrollEdgeEffectStyle('soft', 'top'),
					refreshable(hub.load)
				]}
			>
				{info ? (
					<Section>
						<HStack spacing={14}>
							<Image
								systemName="square.stack.3d.up.fill"
								modifiers={[
									font({ textStyle: 'title2' }),
									foregroundStyle(accent),
									frame({ width: 44, height: 44 }),
									accessibilityHidden(true)
								]}
							/>
							<VStack alignment="leading" spacing={3}>
								<Text modifiers={[font({ textStyle: 'headline' })]}>{environmentName}</Text>
								<Text
									modifiers={[
										font({ textStyle: 'caption', design: 'monospaced' }),
										foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
										textSelection(true)
									]}
								>
									{shortID(info.id)}
								</Text>
								<Text
									modifiers={[
										font({ textStyle: 'caption' }),
										foregroundStyle({ type: 'hierarchical', style: 'secondary' })
									]}
								>{`Created ${swarmDate(info.createdAt)}`}</Text>
							</VStack>
						</HStack>
						{info.rootRotationInProgress ? (
							<Label
								title="Root CA rotation in progress"
								systemImage="arrow.triangle.2.circlepath"
								modifiers={[font({ textStyle: 'callout' }), foregroundStyle(systemColors.orange)]}
							/>
						) : null}
					</Section>
				) : null}
				{hub.errorMessage !== undefined ? (
					<Section>
						<ErrorBanner
							message={hub.errorMessage}
							severity="warning"
							retry={() => void hub.load()}
						/>
					</Section>
				) : null}
				<Section title="Workloads">
					<LinkRow
						title="Services"
						systemImage="shippingbox.fill"
						onPress={() => swarm.openServices(environmentID)}
					/>
					<LinkRow
						title="Stacks"
						systemImage="square.stack.3d.up"
						onPress={() => swarm.openStacks(environmentID)}
					/>
					<LinkRow
						title="Tasks"
						systemImage="checklist"
						onPress={() => swarm.openTasks(environmentID, { kind: 'all' })}
					/>
				</Section>
				<Section title="Cluster">
					<LinkRow
						title="Nodes"
						systemImage="server.rack"
						onPress={() => swarm.openNodes(environmentID)}
					/>
					<LinkRow
						title="Configs"
						systemImage="doc.text"
						onPress={() => swarm.openKeyValues(environmentID, 'config')}
					/>
					<LinkRow
						title="Secrets"
						systemImage="key.fill"
						onPress={() => swarm.openKeyValues(environmentID, 'secret')}
					/>
					<LinkRow
						title="Cluster"
						systemImage="point.3.connected.trianglepath.dotted"
						onPress={() => swarm.openCluster(environmentID)}
					/>
				</Section>
			</List>
		);
	} else if (hub.errorMessage !== undefined) {
		content = (
			<UnavailableView
				title="Couldn't Load Swarm"
				systemImage="exclamationmark.triangle"
				description={hub.errorMessage}
				actions={[{ title: 'Try Again', onPress: () => void hub.load() }]}
			/>
		);
	} else if (hub.isActive === false) {
		content = (
			<UnavailableView
				title="Not in a Swarm"
				systemImage="square.stack.3d.up.slash"
				description={`${environmentName} isn't part of a Docker swarm. Set one up in Arcane on the web.`}
				actions={[{ title: 'Check Again', onPress: hub.checkAgain, isBusy: hub.isChecking }]}
			/>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Swarm' }} />
			<Host style={{ flex: 1 }}>
				<ResourceListContainer isLoading={content === undefined} label="Loading Swarm…" compact>
					{content}
				</ResourceListContainer>
			</Host>
		</>
	);
}
