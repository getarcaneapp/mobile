import { Button, HStack, Label, LabeledContent, Section, Spacer, Text } from '@expo/ui/swift-ui';
import {
	accessibilityLabel,
	buttonStyle,
	labelStyle,
	contentShape,
	font,
	foregroundStyle,
	lineLimit,
	monospacedDigit,
	shapes,
	textSelection
} from '@expo/ui/swift-ui/modifiers';
import type { ReactNode } from 'react';
import type { SFSymbol } from 'sf-symbols-typescript';

import type { ContainerPort } from '@/sdk/models/container/Container';
import type { ContainerHealth } from '@/sdk/models/container/ContainerState';
import { systemColors } from '@/theme/colors';
import { DisclosureChevron } from '@/ui/settings-row';

import {
	healthPresentation,
	portKey,
	publishedPortAddress,
	sortedPorts
} from './container-detail-logic';

export function DetailSection({
	title,
	systemImage,
	children
}: {
	title: string;
	systemImage: string;
	children: ReactNode;
}) {
	return (
		<Section header={<Label title={title} systemImage={systemImage as SFSymbol} />}>
			{children}
		</Section>
	);
}

export function ValueRow({ label, children }: { label: string; children: ReactNode }) {
	return <LabeledContent label={label}>{children}</LabeledContent>;
}

export function LinkRow({
	title,
	systemImage,
	onPress
}: {
	title: string;
	systemImage: string;
	onPress: () => void;
}) {
	return (
		<Button onPress={onPress} modifiers={[buttonStyle('plain')]}>
			<HStack modifiers={[contentShape(shapes.rectangle())]}>
				<Label title={title} systemImage={systemImage as SFSymbol} />
				<Spacer />
				<DisclosureChevron />
			</HStack>
		</Button>
	);
}

export function ContainerPortsSection({
	ports,
	copyAddress
}: {
	ports: ContainerPort[];
	copyAddress: (address: string) => void;
}) {
	return (
		<Section title="Ports">
			{sortedPorts(ports).map((port) => {
				const address = publishedPortAddress(port);
				return (
					<LabeledContent
						key={portKey(port)}
						label={
							<Text
								modifiers={[font({ textStyle: 'body', design: 'monospaced' }), textSelection(true)]}
							>{`${port.privatePort}/${port.type}`}</Text>
						}
					>
						{address !== undefined ? (
							<HStack>
								<Text
									modifiers={[
										font({ textStyle: 'callout', design: 'monospaced' }),
										textSelection(true)
									]}
								>
									{address}
								</Text>
								<Button
									label="Copy address"
									systemImage="doc.on.doc"
									onPress={() => copyAddress(address)}
									modifiers={[
										buttonStyle('borderless'),
										labelStyle('iconOnly'),
										accessibilityLabel(`Copy ${address}`)
									]}
								/>
							</HStack>
						) : (
							<Text modifiers={[foregroundStyle({ type: 'hierarchical', style: 'secondary' })]}>
								Internal
							</Text>
						)}
					</LabeledContent>
				);
			})}
		</Section>
	);
}

export function ContainerHealthSection({
	health,
	onOpenHistory
}: {
	health: ContainerHealth;
	onOpenHistory: () => void;
}) {
	const p = healthPresentation(health.status);
	const color =
		p.color === 'green'
			? systemColors.green
			: p.color === 'red'
				? systemColors.red
				: p.color === 'orange'
					? systemColors.orange
					: ({ type: 'hierarchical', style: 'secondary' } as const);
	return (
		<Section title="Health">
			<HStack spacing={12}>
				<Text>Status</Text>
				<Spacer minLength={16} />
				<Label
					title={p.displayStatus}
					systemImage={p.symbol as SFSymbol}
					modifiers={[foregroundStyle(color), lineLimit(1)]}
				/>
			</HStack>
			<HStack>
				<Text>Failing streak</Text>
				<Spacer minLength={16} />
				<Text
					modifiers={[
						monospacedDigit(),
						foregroundStyle({ type: 'hierarchical', style: 'secondary' })
					]}
				>
					{String(health.failingStreak)}
				</Text>
			</HStack>
			{health.log && health.log.length > 0 ? (
				<LinkRow
					title={`History (${health.log.length})`}
					systemImage="clock.arrow.circlepath"
					onPress={onOpenHistory}
				/>
			) : null}
		</Section>
	);
}
