import { Stack } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';

import type { EnvironmentID } from '@/sdk/client/environment';
import { colors, systemColors } from '@/theme/colors';
import { ErrorBanner } from '@/ui/components/error-banner';
import { ResourceListContainer } from '@/ui/components/paginated-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';
import { UnavailableView } from '@/ui/components/unavailable-view';
import { Icon } from '@/ui/Icon';

import { CenteredMessage, M3Section } from '@/features/containers/android-material';
import { LinkItem } from '@/features/networks/android-parts';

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
	const [refreshing, setRefreshing] = useState(false);
	const { info } = hub;

	let content;
	if (hub.isActive === true) {
		content = (
			<ScrollView
				style={{ backgroundColor: colors.systemGroupedBackground }}
				contentContainerStyle={{ paddingBottom: 32 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						onRefresh={() => {
							setRefreshing(true);
							void hub.load().finally(() => setRefreshing(false));
						}}
					/>
				}
			>
				{info ? (
					<M3Section>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
							<Icon name="square.stack.3d.up.fill" size={28} color={m3.primary} />
							<View style={{ flex: 1, gap: 3 }}>
								<Text style={[m3Type.titleMedium, { color: colors.label }]}>{environmentName}</Text>
								<Text
									selectable
									style={{ fontFamily: monoFamily, fontSize: 12, color: colors.secondaryLabel }}
								>
									{shortID(info.id)}
								</Text>
								<Text
									style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}
								>{`Created ${swarmDate(info.createdAt)}`}</Text>
							</View>
						</View>
						{info.rootRotationInProgress ? (
							<View
								style={{
									flexDirection: 'row',
									alignItems: 'center',
									gap: 8,
									paddingHorizontal: 16,
									paddingBottom: 16
								}}
							>
								<Icon name="arrow.triangle.2.circlepath" size={18} color={systemColors.orange} />
								<Text style={[m3Type.bodyMedium, { color: systemColors.orange }]}>
									Root CA rotation in progress
								</Text>
							</View>
						) : null}
					</M3Section>
				) : null}
				{hub.errorMessage !== undefined ? (
					<View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
						<ErrorBanner
							message={hub.errorMessage}
							severity="warning"
							retry={() => void hub.load()}
						/>
					</View>
				) : null}
				<M3Section title="Workloads">
					<LinkItem
						title="Services"
						icon="shippingbox.fill"
						onPress={() => swarm.openServices(environmentID)}
					/>
					<LinkItem
						title="Stacks"
						icon="square.stack.3d.up"
						onPress={() => swarm.openStacks(environmentID)}
					/>
					<LinkItem
						title="Tasks"
						icon="checklist"
						onPress={() => swarm.openTasks(environmentID, { kind: 'all' })}
					/>
				</M3Section>
				<M3Section title="Cluster">
					<LinkItem
						title="Nodes"
						icon="server.rack"
						onPress={() => swarm.openNodes(environmentID)}
					/>
					<LinkItem
						title="Configs"
						icon="doc.text"
						onPress={() => swarm.openKeyValues(environmentID, 'config')}
					/>
					<LinkItem
						title="Secrets"
						icon="key.fill"
						onPress={() => swarm.openKeyValues(environmentID, 'secret')}
					/>
					<LinkItem
						title="Cluster"
						icon="point.3.connected.trianglepath.dotted"
						onPress={() => swarm.openCluster(environmentID)}
					/>
				</M3Section>
			</ScrollView>
		);
	} else if (hub.errorMessage !== undefined) {
		content = (
			<CenteredMessage
				icon="exclamationmark.triangle"
				title="Couldn't Load Swarm"
				message={hub.errorMessage}
				action={{ title: 'Try Again', onPress: () => void hub.load() }}
			/>
		);
	} else if (hub.isActive === false) {
		content = (
			<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
				<UnavailableView
					title="Not in a Swarm"
					systemImage="square.stack.3d.up.slash"
					description={`${environmentName} isn't part of a Docker swarm. Set one up in Arcane on the web.`}
					actions={[{ title: 'Check Again', onPress: hub.checkAgain, isBusy: hub.isChecking }]}
				/>
			</View>
		);
	}

	return (
		<>
			<Stack.Screen options={{ title: 'Swarm' }} />
			<ResourceListContainer isLoading={content === undefined} label="Loading Swarm…" compact>
				{content}
			</ResourceListContainer>
		</>
	);
}
