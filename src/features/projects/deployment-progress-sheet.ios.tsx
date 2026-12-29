import {
	Button,
	HStack,
	List,
	ProgressView,
	Section,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	background,
	buttonStyle,
	controlSize,
	fixedSize,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	listStyle,
	padding,
	progressViewStyle,
	textSelection,
	tint,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';

import type { DeploymentService } from '@/core/deployment-progress';
import { useDeploymentProgressStore } from '@/stores/deployment-progress-store';
import { useAccentColor } from '@/theme/accent';
import { colors, systemColors } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { ErrorBanner } from '@/ui/components/error-banner';
import { StreamActions, StreamLog } from '@/ui/components/install-stream-sheet';
import { isTerminal, type InstallStreamLine } from '@/ui/components/install-stream.types';
import { Image } from '@/ui/components/swiftui-image';
import { motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { Host } from '@/ui/host';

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
	if (tone === 'active')
		return (
			<ProgressView
				modifiers={[
					controlSize('small'),
					frame({ width: 24, height: 24 }),
					accessibilityHidden(true)
				]}
			/>
		);
	const color =
		tone === 'done'
			? systemColors.green
			: tone === 'failed'
				? systemColors.red
				: colors.tertiaryLabel;
	return (
		<Image
			systemName={toneSymbols[tone]}
			modifiers={[
				font({ textStyle: 'title3' }),
				foregroundStyle(color),
				frame({ width: 24, height: 24 }),
				accessibilityHidden(true)
			]}
		/>
	);
}

function ServiceStatus({ service }: { service: DeploymentService }) {
	const accent = useAccentColor();
	const reduceMotion = useReduceMotion();
	const tone = deploymentServiceTone(service);
	return (
		<HStack
			alignment={tone === 'failed' ? 'top' : 'center'}
			spacing={12}
			modifiers={[padding({ vertical: 2 }), accessibilityElement('combine')]}
		>
			<ServiceIcon tone={tone} />
			<VStack
				alignment="leading"
				spacing={3}
				modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
			>
				<Text modifiers={[font({ textStyle: 'body' }), lineLimit(1), truncationMode('middle')]}>
					{service.name}
				</Text>
				<Text
					modifiers={[
						font({ textStyle: 'subheadline' }),
						foregroundStyle(tone === 'failed' ? systemColors.red : colors.secondaryLabel),
						fixedSize({ horizontal: false, vertical: true }),
						textSelection(tone === 'failed')
					]}
				>
					{deploymentServiceDetail(service)}
				</Text>
				{service.progress !== undefined ? (
					<ProgressView
						value={service.progress}
						modifiers={[
							progressViewStyle('linear'),
							tint(accent),
							padding({ top: 3 }),
							...motionAwareAnimation(Motion.gauge, service.progress, reduceMotion)
						]}
					/>
				) : null}
			</VStack>
		</HStack>
	);
}

function ServiceRow({ name }: { name: string }) {
	const service = useDeploymentProgressStore((s) => s.services[name]);
	return service ? <ServiceStatus service={service} /> : null;
}

const serviceKey = (name: string) => name;

function ServiceList() {
	const order = useDeploymentProgressStore((s) => s.order);
	const message = useDeploymentProgressStore((s) => s.message);
	return (
		<List
			modifiers={[listStyle('insetGrouped'), frame({ maxWidth: Infinity, maxHeight: Infinity })]}
		>
			{message !== undefined ? (
				<Section>
					<ErrorBanner message={message} />
				</Section>
			) : null}
			{order.length > 0 ? (
				<Section>
					<List.ForEach data={order} keyExtractor={serviceKey} estimatedItemSize={60}>
						{({ item }) => <ServiceRow name={item} />}
					</List.ForEach>
				</Section>
			) : message === undefined ? (
				<Section>
					<ProgressView modifiers={[frame({ maxWidth: Infinity })]} />
				</Section>
			) : null}
		</List>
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
	const accent = useAccentColor();
	return (
		<Host style={{ flex: 1 }}>
			<VStack spacing={0} modifiers={[background(colors.systemGroupedBackground)]}>
				<HStack spacing={12} modifiers={[padding({ horizontal: 20, top: 24, bottom: 12 })]}>
					<Text
						modifiers={[font({ textStyle: 'headline' }), lineLimit(1), truncationMode('middle')]}
					>
						{model.title}
					</Text>
					<Spacer minLength={0} />
					{model.canToggleLog ? (
						<Button
							onPress={model.toggleLog}
							modifiers={[buttonStyle('borderless'), tint(accent), fixedSize()]}
						>
							<Text>{model.showsLog ? 'Services' : 'Log'}</Text>
						</Button>
					) : null}
				</HStack>
				{model.showsLog ? (
					<DeploymentLog model={model} onHide={onHide} />
				) : (
					<>
						<ServiceList />
						<DeploymentActions model={model} onHide={onHide} />
					</>
				)}
			</VStack>
		</Host>
	);
}
