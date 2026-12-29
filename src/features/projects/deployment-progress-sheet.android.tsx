import { Stack } from 'expo-router';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import type { DeploymentService } from '@/core/deployment-progress';
import { useDeploymentProgressStore } from '@/stores/deployment-progress-store';
import { useAccentColor } from '@/theme/accent';
import { colors, systemColors } from '@/theme/colors';
import { Meter } from '@/ui/charts/meter';
import { ErrorBanner } from '@/ui/components/error-banner';
import {
	GroupedFlashList,
	groupPosition,
	type GroupedListEntry
} from '@/ui/components/grouped-flash-list';
import { StreamActions, StreamLog } from '@/ui/components/install-stream-sheet';
import { isTerminal, type InstallStreamLine } from '@/ui/components/install-stream.types';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import {
	deploymentServiceDetail,
	deploymentServiceTone,
	toneSymbols,
	type DeploymentServiceTone
} from './deployment-service-status';
import {
	useDeploymentProgressSheet,
	useOperationLines,
	type DeploymentProgressSheetModel,
	type DeploymentProgressSheetProps
} from './use-deployment-progress-sheet';

function ServiceIcon({ tone }: { tone: DeploymentServiceTone }) {
	const accent = useAccentColor();
	if (tone === 'active')
		return (
			<View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
				<ActivityIndicator size="small" color={accent} />
			</View>
		);
	const color =
		tone === 'done' ? systemColors.green : tone === 'failed' ? m3.error : colors.tertiaryLabel;
	return <Icon name={toneSymbols[tone]} size={24} color={color} />;
}

function ServiceStatus({ service }: { service: DeploymentService }) {
	const accent = useAccentColor();
	const tone = deploymentServiceTone(service);
	const isFailed = tone === 'failed';
	return (
		<View
			accessible
			style={{
				flexDirection: 'row',
				alignItems: isFailed ? 'flex-start' : 'center',
				gap: 16,
				minHeight: 72,
				paddingHorizontal: 16,
				paddingVertical: 12
			}}
		>
			<ServiceIcon tone={tone} />
			<View style={{ flex: 1, gap: 2 }}>
				<Text
					style={[m3Type.bodyLarge, { color: colors.label }]}
					numberOfLines={1}
					ellipsizeMode="middle"
				>
					{service.name}
				</Text>
				<Text
					selectable={isFailed}
					style={[m3Type.bodyMedium, { color: isFailed ? m3.error : colors.secondaryLabel }]}
				>
					{deploymentServiceDetail(service)}
				</Text>
				{service.progress !== undefined ? (
					<View style={{ paddingTop: 6 }}>
						<Meter fraction={service.progress} tint={accent} />
					</View>
				) : null}
			</View>
		</View>
	);
}

function ServiceRow({ name }: { name: string }) {
	const service = useDeploymentProgressStore((s) => s.services[name]);
	return service ? <ServiceStatus service={service} /> : null;
}

const renderService = (entry: GroupedListEntry) => <ServiceRow name={entry.key} />;

function ServiceList() {
	const order = useDeploymentProgressStore((s) => s.order);
	const message = useDeploymentProgressStore((s) => s.message);
	return (
		<View style={{ flex: 1 }}>
			<GroupedFlashList
				data={order.map((name, index) => ({
					key: name,
					type: 'service',
					grouped: groupPosition(index, order.length)
				}))}
				renderEntry={renderService}
				header={
					message !== undefined ? (
						<View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
							<ErrorBanner message={message} />
						</View>
					) : order.length === 0 ? (
						<ActivityIndicator style={{ padding: 24 }} />
					) : null
				}
				contentContainerStyle={{ paddingVertical: 16 }}
			/>
		</View>
	);
}

type DeploymentActionsProps = {
	model: DeploymentProgressSheetModel;
	copyableLines?: readonly InstallStreamLine[];
	onHide: () => void;
};

function DeploymentActions({ model, copyableLines, onHide }: DeploymentActionsProps) {
	const accent = useAccentColor();
	return (
		<StreamActions
			status={model.status}
			copyableLines={copyableLines}
			tint={accent}
			colors={{
				label: colors.label,
				fill: colors.secondarySystemGroupedBackground,
				caption: colors.secondaryLabel
			}}
			onCancel={model.cancel}
			onDone={model.finish}
			onHide={onHide}
			onRetry={model.retry}
		/>
	);
}

function DeploymentLog({ model, onHide }: Omit<DeploymentActionsProps, 'copyableLines'>) {
	const lines = useOperationLines();
	return (
		<>
			<StreamLog lines={lines} isRunning={!isTerminal(model.status)} />
			<DeploymentActions model={model} copyableLines={lines} onHide={onHide} />
		</>
	);
}

export function DeploymentProgressSheet({ onHide }: DeploymentProgressSheetProps) {
	const model = useDeploymentProgressSheet();
	return (
		<View style={{ flex: 1, backgroundColor: colors.systemGroupedBackground }}>
			{model.canToggleLog ? (
				<Stack.Toolbar placement="right">
					<Stack.Toolbar.View>
						<Pressable
							onPress={model.toggleLog}
							accessibilityRole="button"
							android_ripple={{ color: colors.separator as string, borderless: true }}
							style={{ minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' }}
						>
							<Text style={[m3Type.labelLarge, { color: m3.primary }]}>
								{model.showsLog ? 'Services' : 'Log'}
							</Text>
						</Pressable>
					</Stack.Toolbar.View>
				</Stack.Toolbar>
			) : null}
			{model.showsLog ? (
				<DeploymentLog model={model} onHide={onHide} />
			) : (
				<>
					<ServiceList />
					<DeploymentActions model={model} onHide={onHide} />
				</>
			)}
		</View>
	);
}
