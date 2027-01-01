import {
	Button,
	ContextMenu,
	Divider,
	HStack,
	Overlay,
	RNHostView,
	RoundedRectangle,
	Spacer,
	Text,
	VStack
} from '@expo/ui/swift-ui';
import { MetricRing } from '@/ui/charts/metric-ring';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityHint,
	accessibilityLabel,
	accessibilityValue,
	contentShape,
	contentTransition,
	disabled,
	font,
	foregroundStyle,
	frame,
	layoutPriority,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	padding,
	shapes,
	strokeBorder,
	truncationMode,
	tint
} from '@expo/ui/swift-ui/modifiers';
import { Fragment, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { SFSymbol } from 'sf-symbols-typescript';

import { parseHex, systemColors } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { cardRowLinkStyle, hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { DestructiveLabel } from '@/ui/components/labels';
import { DashboardCardBackground } from '@/ui/components/swiftui-surfaces';

import type { EnvironmentRowProps } from './environment-row.types';
import { environmentCardFields } from '../agent-card-fields';
import { useAgentCardFields } from '../use-agent-card-fields';
import {
	revealedEnvironmentIDs,
	ringGauges,
	ringValueText,
	useEnvironmentRow
} from '../use-environment-row';

const statusColors = () =>
	({
		orange: systemColors.orange,
		secondary: { type: 'hierarchical', style: 'secondary' },
		green: systemColors.green
	}) as const;

function Count({
	value,
	systemImage,
	tint,
	label,
	highlight
}: {
	value: string;
	systemImage: string;
	tint: string;
	label: string;
	highlight?: string;
}) {
	const reduceMotion = useReduceMotion();
	return (
		<HStack
			spacing={4}
			modifiers={[accessibilityElement('ignore'), accessibilityLabel(`${label}: ${value}`)]}
		>
			<Image
				systemName={systemImage as SFSymbol}
				modifiers={[font({ size: 10, weight: 'semibold' }), foregroundStyle(tint)]}
			/>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					monospacedDigit(),
					lineLimit(1),
					minimumScaleFactor(0.7),
					foregroundStyle(highlight ?? { type: 'hierarchical', style: 'primary' }),
					contentTransition('numericText'),
					...motionAwareAnimation(Motion.state, hashKey(value), reduceMotion)
				]}
			>
				{value}
			</Text>
		</HStack>
	);
}

function RingGauge({
	title,
	percent,
	tint,
	revealed,
	valueText,
	spokenLabel,
	spokenValue
}: {
	title: string;
	percent: number | undefined;
	tint: string;
	revealed: boolean;
	valueText?: string;
	spokenLabel?: string;
	spokenValue?: string;
}) {
	const value = Math.min(Math.max(percent ?? 0, 0), 100);
	const shownValue = valueText ?? ringValueText(percent);
	const label = spokenLabel ?? title;
	const spoken =
		spokenValue ?? (percent === undefined ? 'Unavailable' : `${Math.round(percent)} percent`);
	return (
		<HStack
			spacing={7}
			modifiers={[
				accessibilityElement('ignore'),
				accessibilityLabel(label),
				accessibilityValue(spoken)
			]}
		>
			<HStack modifiers={[frame({ width: 18, height: 18 })]}>
				<RNHostView matchContents>
					<View>
						<MetricRing
							motion="follow"
							progress={(revealed ? value : 0) / 100}
							tint={tint}
							size={18}
							lineWidth={3}
						/>
					</View>
				</RNHostView>
			</HStack>
			<Text
				modifiers={[
					font({ textStyle: 'caption' }),
					lineLimit(1),
					minimumScaleFactor(0.8),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' })
				]}
			>
				{title}
			</Text>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					monospacedDigit(),
					lineLimit(1),
					minimumScaleFactor(0.7),
					layoutPriority(1),
					foregroundStyle({ type: 'hierarchical', style: 'primary' }),
					contentTransition('numericText')
				]}
			>
				{shownValue}
			</Text>
		</HStack>
	);
}

export function EnvironmentRow(props: EnvironmentRowProps) {
	const { environment, dockerInfo, isActive, allEnvironmentsPreview, onOpen, onRefresh } = props;
	const row = useEnvironmentRow(environment, dockerInfo, onRefresh);
	const { isVisible } = useAgentCardFields(environmentCardFields);
	const name = environment.name ?? environment.id;
	const [revealed] = useState(() => {
		const seen = revealedEnvironmentIDs.has(environment.id);
		revealedEnvironmentIDs.add(environment.id);
		return seen;
	});
	const [gaugesRevealed, setGaugesRevealed] = useState(revealed);
	useEffect(() => {
		if (gaugesRevealed) return;
		const timer = setTimeout(() => setGaugesRevealed(true), 200);
		return () => clearTimeout(timer);
	}, [gaugesRevealed]);
	const borderColor = allEnvironmentsPreview && row.colorHex ? parseHex(row.colorHex) : undefined;
	const gauges = ringGauges(row, isVisible);

	const card = (
		<DashboardCardBackground isHighlighted={isActive && !allEnvironmentsPreview}>
			<Button
				onPress={() => onOpen(environment)}
				modifiers={[
					cardRowLinkStyle(),
					accessibilityHint('Opens system details. Hold for actions.')
				]}
			>
				<VStack
					alignment="leading"
					spacing={16}
					modifiers={[
						padding({ all: 16 }),
						frame({ maxWidth: Infinity, alignment: 'leading' }),
						contentShape(shapes.rectangle())
					]}
				>
					<VStack
						alignment="leading"
						spacing={4}
						modifiers={[
							accessibilityElement('combine'),
							accessibilityLabel(`${name}, ${row.subtitle}`)
						]}
					>
						<HStack alignment="firstTextBaseline" spacing={10}>
							<Image
								systemName="circle.fill"
								modifiers={[
									font({ size: 8 }),
									foregroundStyle(statusColors()[row.statusTint]),
									accessibilityHidden(true)
								]}
							/>
							<Text
								modifiers={[
									font({ textStyle: 'headline' }),
									foregroundStyle({ type: 'hierarchical', style: 'primary' }),
									lineLimit(1),
									truncationMode('middle')
								]}
							>
								{name}
							</Text>
							<Spacer minLength={10} />
							<HStack spacing={10} modifiers={[layoutPriority(1)]}>
								{isVisible('updates') ? (
									<Count
										value={row.updatesText}
										systemImage="arrow.triangle.2.circlepath"
										tint={systemColors.green}
										label="Updates"
									/>
								) : null}
								{isVisible('containers') ? (
									<Count
										value={row.containersText}
										systemImage="cube.box.fill"
										tint={systemColors.orange}
										label="Containers"
									/>
								) : null}
								{isVisible('images') ? (
									<Count
										value={row.imagesText}
										systemImage="square.3.layers.3d.top.filled"
										tint={systemColors.purple}
										label="Images"
									/>
								) : null}
								{isVisible('risk') ? (
									<Count
										value={row.vulnerabilitiesText}
										systemImage="exclamationmark.shield.fill"
										tint={row.vulnerabilities > 0 ? systemColors.red : '#8E8E93'}
										label="Vulnerabilities"
										highlight={row.vulnerabilities > 0 ? systemColors.red : undefined}
									/>
								) : null}
							</HStack>
						</HStack>
						<HStack spacing={8} modifiers={[padding({ leading: 18 })]}>
							<Text
								modifiers={[
									font({ textStyle: 'caption', design: 'monospaced' }),
									foregroundStyle(
										row.streamError
											? systemColors.orange
											: { type: 'hierarchical', style: 'secondary' }
									),
									lineLimit(1)
								]}
							>
								{row.subtitle}
							</Text>
							{row.isSyncing ? (
								<Image
									systemName="arrow.triangle.2.circlepath"
									modifiers={[
										font({ textStyle: 'caption', weight: 'semibold' }),
										foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
										accessibilityLabel('Syncing')
									]}
								/>
							) : null}
						</HStack>
					</VStack>
					{gauges.length > 0 ? (
						<HStack spacing={0}>
							{gauges.map((gauge, index) => (
								<Fragment key={gauge.title}>
									{index > 0 ? <Spacer minLength={12} /> : null}
									<RingGauge {...gauge} revealed={gaugesRevealed} />
								</Fragment>
							))}
						</HStack>
					) : null}
				</VStack>
			</Button>
		</DashboardCardBackground>
	);

	return (
		<ContextMenu>
			<ContextMenu.Trigger>
				{borderColor ? (
					<Overlay>
						{card}
						<Overlay.Content>
							<RoundedRectangle
								cornerRadius={Radius.card}
								modifiers={[
									foregroundStyle('#00000000'),
									strokeBorder({
										color: borderColor,
										style: { lineWidth: 1.5 },
										shape: 'roundedRectangle',
										cornerRadius: Radius.card
									})
								]}
							/>
						</Overlay.Content>
					</Overlay>
				) : (
					card
				)}
			</ContextMenu.Trigger>
			<ContextMenu.Items>
				{allEnvironmentsPreview ? (
					<Button
						label="Agent Color"
						systemImage="paintpalette"
						onPress={() => props.onColor(environment)}
					/>
				) : null}
				{!isActive && !allEnvironmentsPreview ? (
					<Button
						label="Use Agent"
						systemImage="checkmark.circle"
						onPress={() => props.onUseEnvironment(environment)}
					/>
				) : null}
				<Button
					label="View Details"
					systemImage="info.circle"
					onPress={() => onOpen(environment)}
				/>
				<Divider />
				<Button
					label="Sync"
					systemImage="arrow.triangle.2.circlepath"
					onPress={() => void row.sync()}
					modifiers={[disabled(row.isSyncing)]}
				/>
				{row.canUpgrade ? (
					<Button
						label="Upgrade Arcane"
						systemImage="arrow.up.circle"
						onPress={() => props.onUpgrade(environment.id)}
					/>
				) : null}
				{row.canPrune ? (
					<Button
						onPress={() => props.onPrune(environment.id)}
						modifiers={[tint(systemColors.red)]}
					>
						<DestructiveLabel text="System Prune" />
					</Button>
				) : null}
			</ContextMenu.Items>
		</ContextMenu>
	);
}
