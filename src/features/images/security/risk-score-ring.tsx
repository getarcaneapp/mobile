import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import {
	cancelAnimation,
	Easing,
	useDerivedValue,
	useAnimatedReaction,
	useSharedValue,
	withTiming
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, systemColors } from '@/theme/colors';
import { RingShape } from '@/ui/charts/ring-shape';
import { useReduceMotion } from '@/ui/components/accessibility';

export const riskScoreReveal = { duration: 1100, x1: 0.22, y1: 1, x2: 0.36, y2: 1 } as const;

const easing = Easing.bezier(
	riskScoreReveal.x1,
	riskScoreReveal.y1,
	riskScoreReveal.x2,
	riskScoreReveal.y2
);

type RevealState = { displayed: number; hasAnimated: boolean };

const reveals = new Map<string, RevealState>();

function revealState(key: string): RevealState {
	let state = reveals.get(key);
	if (!state) {
		state = { displayed: 0, hasAnimated: false };
		reveals.set(key, state);
	}
	return state;
}

export function releaseRiskScoreMemory(key: string) {
	reveals.delete(key);
}

export function RiskScoreRing({
	target,
	unavailable,
	color,
	memoryKey,
	size = 170,
	lineWidth = 14
}: {
	target: number;
	unavailable: boolean;
	color?: string;
	memoryKey: string;
	size?: number;
	lineWidth?: number;
}) {
	const reduceMotion = useReduceMotion();
	const value = useSharedValue(revealState(memoryKey).displayed);
	const [displayed, setDisplayed] = useState(() => Math.round(revealState(memoryKey).displayed));

	useAnimatedReaction(
		() => Math.round(Math.min(Math.max(value.value, 0), 100)),
		(current, previous) => {
			if (current !== previous) scheduleOnRN(setDisplayed, current);
		}
	);

	useEffect(() => {
		const state = revealState(memoryKey);
		if (state.hasAnimated && state.displayed === target) {
			value.set(target);
			return;
		}
		state.hasAnimated = true;
		if (reduceMotion) {
			state.displayed = target;
			value.set(target);
			return;
		}
		state.displayed = target;
		value.set(withTiming(target, { duration: riskScoreReveal.duration, easing }));
		return () => {
			state.displayed = value.value;
			cancelAnimation(value);
		};
	}, [target, reduceMotion, memoryKey, value]);

	const fraction = useDerivedValue(() => value.value / 100);
	const fontSize = Math.round(size * 0.31);
	const rounded = Platform.OS === 'ios' ? 'ui-rounded' : undefined;

	return (
		<View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
			<View style={{ position: 'absolute' }}>
				<RingShape
					value={fraction}
					tint={color ?? systemColors.gray}
					size={size}
					lineWidth={lineWidth}
				/>
			</View>
			<View style={{ alignItems: 'center', gap: 2 }}>
				{unavailable ? (
					<Text
						allowFontScaling={false}
						style={{ fontSize, fontWeight: '600', fontFamily: rounded, color: colors.label }}
					>
						–
					</Text>
				) : (
					<>
						<Text
							allowFontScaling={false}
							style={{
								fontSize,
								fontWeight: '600',
								fontFamily: rounded,
								fontVariant: ['tabular-nums'],
								color: colors.label
							}}
						>
							{String(displayed)}
						</Text>
						<Text allowFontScaling={false} style={{ fontSize: 12, color: colors.secondaryLabel }}>
							/ 100
						</Text>
					</>
				)}
			</View>
		</View>
	);
}
