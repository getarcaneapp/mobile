import { Background, Overlay, RoundedRectangle } from '@expo/ui/swift-ui';
import {
	containerBackground,
	foregroundStyle,
	glassEffect,
	shadow,
	strokeBorder,
	type ModifierConfig
} from '@expo/ui/swift-ui/modifiers';
import type { ReactNode } from 'react';

import { useAccentColor } from '@/theme/accent';
import { colors, withOpacity } from '@/theme/colors';
import { Radius } from '@/theme/tokens';

import { useIsDark, useReduceTransparency } from './accessibility';

export const sheetGlassModifiers = (): ModifierConfig[] => [
	containerBackground('#00000000', 'navigation')
];

type GlassShape = 'circle' | 'capsule' | 'rectangle' | 'roundedRectangle';

export function glassEffectCompat({
	tint,
	interactive,
	shape = 'capsule',
	cornerRadius
}: {
	tint?: string;
	interactive?: boolean;
	shape?: GlassShape;
	cornerRadius?: number;
} = {}): ModifierConfig {
	return glassEffect({ glass: { variant: 'regular', tint, interactive }, shape, cornerRadius });
}

export function glassChipCompat({
	tint,
	interactive,
	shape = 'circle',
	cornerRadius
}: {
	tint: string;
	interactive?: boolean;
	shape?: GlassShape;
	cornerRadius?: number;
}): ModifierConfig {
	return glassEffectCompat({ tint, interactive, shape, cornerRadius });
}

export const floatingSurfaceShadow = (): ModifierConfig =>
	shadow({ color: '#0000002E', radius: 12, y: 4 });

export function RaisedChipBackground({
	cornerRadius = Radius.nested,
	children
}: {
	cornerRadius?: number;
	children: ReactNode;
}) {
	return (
		<Background>
			{children}
			<Background.Content>
				<RoundedRectangle
					cornerRadius={cornerRadius}
					modifiers={[
						foregroundStyle(colors.tertiarySystemGroupedBackground),
						shadow({ color: '#00000026', radius: 3, y: 1 })
					]}
				/>
			</Background.Content>
		</Background>
	);
}

function CardRim({
	color,
	lineWidth,
	cornerRadius
}: {
	color: string;
	lineWidth: number;
	cornerRadius: number;
}) {
	return (
		<Overlay.Content>
			<RoundedRectangle
				cornerRadius={cornerRadius}
				modifiers={[
					foregroundStyle('#00000000'),
					strokeBorder({ color, style: { lineWidth }, shape: 'roundedRectangle', cornerRadius })
				]}
			/>
		</Overlay.Content>
	);
}

type CardBackgroundProps = {
	cornerRadius?: number;
	isHighlighted?: boolean;
	children: ReactNode;
};

export function DashboardCardBackground({
	cornerRadius = Radius.card,
	isHighlighted = false,
	children
}: CardBackgroundProps) {
	const accent = useAccentColor();
	const card = (
		<Background>
			{children}
			<Background.Content>
				<RoundedRectangle
					cornerRadius={cornerRadius}
					modifiers={[foregroundStyle(colors.secondarySystemGroupedBackground)]}
				/>
			</Background.Content>
		</Background>
	);
	if (!isHighlighted) return card;
	return (
		<Overlay>
			{card}
			<CardRim color={withOpacity(accent, 0.45)} lineWidth={1.5} cornerRadius={cornerRadius} />
		</Overlay>
	);
}

export function GlassCardBackground({
	cornerRadius = Radius.card,
	isHighlighted = false,
	children
}: CardBackgroundProps) {
	const isDark = useIsDark();
	const reduceTransparency = useReduceTransparency();
	const accent = useAccentColor();
	if (reduceTransparency)
		return (
			<DashboardCardBackground cornerRadius={cornerRadius} isHighlighted={isHighlighted}>
				{children}
			</DashboardCardBackground>
		);
	return (
		<Overlay>
			<Background
				modifiers={[
					glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius })
				]}
			>
				{children}
			</Background>
			<CardRim
				color={isHighlighted ? withOpacity(accent, 0.45) : isDark ? '#FFFFFF14' : '#FFFFFF80'}
				lineWidth={isHighlighted ? 1.5 : 1}
				cornerRadius={cornerRadius}
			/>
		</Overlay>
	);
}
