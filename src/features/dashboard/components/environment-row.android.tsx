import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { colors, parseHex, systemColors } from '@/theme/colors';
import { Radius } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { monoFamily, m3Type } from '@/ui/components/type-scale';
import { GlassCard } from '@/ui/components/surfaces';

import { environmentCardFields } from '../agent-card-fields';
import { useAgentCardFields } from '../use-agent-card-fields';
import {
	revealedEnvironmentIDs,
	ringGauges,
	ringValueText,
	useEnvironmentRow
} from '../use-environment-row';
import type { EnvironmentRowProps } from './environment-row.types';
import { MaterialMenu } from './material-menu';
import { MetricRing } from './metric-ring';

const statusColors = () =>
	({
		orange: systemColors.orange,
		secondary: colors.secondaryLabel,
		green: systemColors.green
	}) as const;

function Count({
	value,
	icon,
	tint,
	label,
	highlight
}: {
	value: string;
	icon: string;
	tint: string;
	label: string;
	highlight?: string;
}) {
	return (
		<View
			accessible
			accessibilityLabel={`${label}: ${value}`}
			style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
		>
			<Icon name={icon} size={12} color={tint} />
			<Text
				style={[
					m3Type.titleSmall,
					{ color: highlight ?? colors.label, fontVariant: ['tabular-nums'] }
				]}
			>
				{value}
			</Text>
		</View>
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
		<View
			accessible
			accessibilityLabel={label}
			accessibilityValue={{ text: spoken }}
			style={{ flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1, minWidth: 0 }}
		>
			<MetricRing progress={(revealed ? value : 0) / 100} tint={tint} size={18} lineWidth={3} />
			<Text
				numberOfLines={1}
				style={[m3Type.bodySmall, { flexShrink: 1, color: colors.secondaryLabel }]}
			>
				{title}
			</Text>
			<Text
				numberOfLines={1}
				style={[m3Type.titleSmall, { color: colors.label, fontVariant: ['tabular-nums'] }]}
			>
				{shownValue}
			</Text>
		</View>
	);
}

export function EnvironmentRow(props: EnvironmentRowProps) {
	const { environment, dockerInfo, isActive, allEnvironmentsPreview, onOpen, onRefresh } = props;
	const row = useEnvironmentRow(environment, dockerInfo, onRefresh);
	const { isVisible } = useAgentCardFields(environmentCardFields);
	const [menuOpen, setMenuOpen] = useState(false);
	const [gaugesRevealed, setGaugesRevealed] = useState(() => {
		const seen = revealedEnvironmentIDs.has(environment.id);
		revealedEnvironmentIDs.add(environment.id);
		return seen;
	});
	useEffect(() => {
		if (gaugesRevealed) return;
		const timer = setTimeout(() => setGaugesRevealed(true), 200);
		return () => clearTimeout(timer);
	}, [gaugesRevealed]);

	const name = environment.name ?? environment.id;
	const borderColor = allEnvironmentsPreview && row.colorHex ? parseHex(row.colorHex) : undefined;
	const gauges = ringGauges(row, isVisible);

	return (
		<View>
			<GlassCard
				isHighlighted={isActive && !allEnvironmentsPreview}
				style={[{ overflow: 'hidden' }, borderColor ? { borderWidth: 1.5, borderColor } : null]}
			>
				<Pressable
					onPress={() => onOpen(environment)}
					onLongPress={() => setMenuOpen(true)}
					android_ripple={{ color: colors.separator as string }}
					accessibilityRole="button"
					accessibilityHint="Opens system details. Hold for actions."
					style={{ padding: 16, gap: 16, borderRadius: Radius.card }}
				>
					<View style={{ gap: 4 }} accessible accessibilityLabel={`${name}, ${row.subtitle}`}>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
							<View
								style={{
									width: 8,
									height: 8,
									borderRadius: 4,
									backgroundColor: statusColors()[row.statusTint]
								}}
							/>
							<Text
								numberOfLines={1}
								ellipsizeMode="middle"
								style={[m3Type.titleMedium, { flexShrink: 1, color: colors.label }]}
							>
								{name}
							</Text>
							<View style={{ flex: 1, minWidth: 10 }} />
							<View style={{ flexDirection: 'row', gap: 10 }}>
								{isVisible('updates') ? (
									<Count
										value={row.updatesText}
										icon="arrow.triangle.2.circlepath"
										tint={systemColors.green}
										label="Updates"
									/>
								) : null}
								{isVisible('containers') ? (
									<Count
										value={row.containersText}
										icon="cube.box.fill"
										tint={systemColors.orange}
										label="Containers"
									/>
								) : null}
								{isVisible('images') ? (
									<Count
										value={row.imagesText}
										icon="square.3.layers.3d.top.filled"
										tint={systemColors.purple}
										label="Images"
									/>
								) : null}
								{isVisible('risk') ? (
									<Count
										value={row.vulnerabilitiesText}
										icon="exclamationmark.shield.fill"
										tint={
											row.vulnerabilities > 0 ? systemColors.red : (colors.secondaryLabel as string)
										}
										label="Vulnerabilities"
										highlight={row.vulnerabilities > 0 ? systemColors.red : undefined}
									/>
								) : null}
							</View>
						</View>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 18 }}>
							<Text
								numberOfLines={1}
								style={[
									m3Type.bodySmall,
									{
										fontFamily: monoFamily,
										color: row.streamError ? systemColors.orange : colors.secondaryLabel
									}
								]}
							>
								{row.subtitle}
							</Text>
							{row.isSyncing ? (
								<Icon
									name="arrow.triangle.2.circlepath"
									size={12}
									color={colors.secondaryLabel}
									accessibilityLabel="Syncing"
								/>
							) : null}
						</View>
					</View>
					{gauges.length > 0 ? (
						<View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
							{gauges.map((gauge) => (
								<RingGauge key={gauge.title} {...gauge} revealed={gaugesRevealed} />
							))}
						</View>
					) : null}
				</Pressable>
			</GlassCard>
			<MaterialMenu
				expanded={menuOpen}
				onDismiss={() => setMenuOpen(false)}
				entries={[
					...(allEnvironmentsPreview
						? [
								{
									kind: 'item' as const,
									id: 'color',
									title: 'Agent Color',
									onPress: () => props.onColor(environment)
								}
							]
						: []),
					...(!isActive && !allEnvironmentsPreview
						? [
								{
									kind: 'item' as const,
									id: 'use',
									title: 'Use Agent',
									onPress: () => props.onUseEnvironment(environment)
								}
							]
						: []),
					{
						kind: 'item',
						id: 'details',
						title: 'View Details',
						onPress: () => onOpen(environment)
					},
					{ kind: 'divider', id: 'divider' },
					{
						kind: 'item',
						id: 'sync',
						title: 'Sync',
						disabled: row.isSyncing,
						onPress: () => void row.sync()
					},
					...(row.canUpgrade
						? [
								{
									kind: 'item' as const,
									id: 'upgrade',
									title: 'Upgrade Arcane',
									onPress: () => props.onUpgrade(environment.id)
								}
							]
						: []),
					...(row.canPrune
						? [
								{
									kind: 'item' as const,
									id: 'prune',
									title: 'System Prune',
									destructive: true,
									onPress: () => props.onPrune(environment.id)
								}
							]
						: [])
				]}
			/>
		</View>
	);
}
