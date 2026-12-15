import { MenuView } from '@react-native-menu/menu';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

import { CenteredMessage, M3Section } from '@/features/containers/android-material';
import { TextRow } from '@/features/volumes/android-rows';
import type {
	PatchDeployment,
	PatchDeploymentDecision
} from '@/sdk/models/updater/PatchDeployment';
import { colors, systemColors } from '@/theme/colors';
import { ArcaneLoadingView } from '@/ui/components/arcane-loading-view';
import { GroupedFlashList, groupPosition } from '@/ui/components/grouped-flash-list';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import {
	patchDecisionTitle,
	patchDeploymentSubtitle,
	usePatchDeployments,
	type PatchDeploymentsModel
} from './use-patch-deployments';

function DeploymentRow({
	model,
	deployment
}: {
	model: PatchDeploymentsModel;
	deployment: PatchDeployment;
}) {
	const decisions = model.decisions(deployment);
	const busy = model.busyID === deployment.id;
	return (
		<View
			style={{
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				minHeight: 64,
				paddingLeft: 16,
				paddingRight: decisions.length > 0 || busy ? 4 : 16,
				paddingVertical: 10
			}}
		>
			<View style={{ flex: 1, gap: 2 }}>
				<Text style={[m3Type.bodyLarge, { color: colors.label }]}>{deployment.workload}</Text>
				<Text
					style={[
						m3Type.bodySmall,
						{
							color: deployment.status === 'pending' ? systemColors.orange : colors.secondaryLabel
						}
					]}
				>
					{patchDeploymentSubtitle(deployment)}
				</Text>
			</View>
			{busy ? (
				<View style={{ padding: 12 }}>
					<ActivityIndicator size="small" />
				</View>
			) : decisions.length > 0 ? (
				<MenuView
					actions={decisions.map((decision) => ({
						id: decision,
						title: patchDecisionTitle[decision],
						attributes: { destructive: decision !== 'approve' }
					}))}
					onPressAction={({ nativeEvent }) =>
						model.confirm(deployment, nativeEvent.event as PatchDeploymentDecision)
					}
				>
					<View
						accessible
						accessibilityRole="button"
						accessibilityLabel={`Actions for ${deployment.workload}`}
						style={{ padding: 12 }}
					>
						<Icon name="ellipsis.circle" size={22} color={m3.onSurfaceVariant} />
					</View>
				</MenuView>
			) : null}
		</View>
	);
}

export function PatchDeploymentsScreen() {
	const { envID = '0' } = useLocalSearchParams<{ envID?: string }>();
	const model = usePatchDeployments(envID);
	const [refreshing, setRefreshing] = useState(false);
	const count = model.deployments.length;
	return (
		<>
			<Stack.Screen options={{ title: 'Patch Deployments' }} />
			<GroupedFlashList
				data={model.deployments.map((deployment, index) => ({
					key: deployment.id,
					type: 'deployment',
					deployment,
					grouped: groupPosition(index, count)
				}))}
				extraData={model}
				renderEntry={(entry) => <DeploymentRow model={model} deployment={entry.deployment} />}
				contentContainerStyle={{ paddingTop: 12, paddingBottom: 32 }}
				refreshControl={
					<RefreshControl
						refreshing={refreshing}
						onRefresh={() => {
							setRefreshing(true);
							void model.refresh().finally(() => setRefreshing(false));
						}}
					/>
				}
				header={
					model.errorMessage !== undefined ? (
						<M3Section>
							<TextRow text={model.errorMessage} color={systemColors.red} />
						</M3Section>
					) : null
				}
				footer={
					!model.isLoaded && model.errorMessage === undefined ? (
						<View style={{ padding: 16, alignItems: 'center' }}>
							<ArcaneLoadingView />
						</View>
					) : model.isLoaded && count === 0 && model.errorMessage === undefined ? (
						<CenteredMessage icon="shield" title="No Patch Deployments" message="" />
					) : null
				}
			/>
		</>
	);
}
