import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { useAccentColor } from '@/theme/accent';
import { colors } from '@/theme/colors';
import { Motion } from '@/theme/tokens';

import { useReduceMotion } from './accessibility';
import { ArcaneLogoTrace, useTraceClock } from './arcane-logo-trace';

export type ArcaneLoadingStyle = 'regular' | 'inline';

export type ArcaneLoadingViewProps = {
	label?: string;
	variant?: ArcaneLoadingStyle;
};

export const loadingAppearanceDelayMs = 250;

export function useLoadingAppearance(variant: ArcaneLoadingStyle): boolean {
	const [appeared, setAppeared] = useState(variant === 'inline');
	useEffect(() => {
		if (appeared) return;
		const timer = setTimeout(() => setAppeared(true), loadingAppearanceDelayMs);
		return () => clearTimeout(timer);
	}, [appeared]);
	return appeared;
}

export function ArcaneLoadingView({ label, variant = 'regular' }: ArcaneLoadingViewProps) {
	const appeared = useLoadingAppearance(variant);
	const accent = useAccentColor();
	const reduceMotion = useReduceMotion();
	const time = useTraceClock('shared', 0, appeared && !reduceMotion);
	const logoWidth = variant === 'regular' ? 56 : 22;

	const caption = label ? (
		<Text
			style={{
				color: colors.secondaryLabel,
				fontSize:
					variant === 'regular'
						? Platform.select({ ios: 15, default: 14 })
						: Platform.select({ ios: 17, default: 16 })
			}}
		>
			{label}
		</Text>
	) : null;

	return (
		<Animated.View
			accessible={appeared}
			accessibilityRole="progressbar"
			accessibilityLabel={label ?? 'Loading'}
			style={{
				alignItems: 'center',
				justifyContent: 'center',
				opacity: appeared ? 1 : 0,
				transform: [{ scale: appeared || reduceMotion ? 1 : 0.96 }],
				transitionProperty: ['opacity', 'transform'],
				transitionDuration: reduceMotion ? 0 : Motion.state.duration,
				transitionTimingFunction: 'ease-out'
			}}
		>
			{reduceMotion ? (
				<View style={{ alignItems: 'center', gap: 8 }}>
					<ActivityIndicator color={Platform.OS === 'android' ? accent : undefined} />
					{caption}
				</View>
			) : (
				<View
					style={{
						flexDirection: variant === 'regular' ? 'column' : 'row',
						alignItems: 'center',
						gap: variant === 'regular' ? 12 : 10
					}}
				>
					<ArcaneLogoTrace
						width={logoWidth}
						accent={accent}
						time={time}
						loops
						silhouetteOpacity={0.12}
					/>
					{caption}
				</View>
			)}
		</Animated.View>
	);
}
