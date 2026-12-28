import { View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';

import { useReduceMotion } from './accessibility';

const waveDuration = 1800;
const waveDelays = [0, 600, 1200];
const waveEasing = cubicBezier(0.2, 0.6, 0.35, 1);
const waveStops = [
	{ offset: 0, opacity: 0 },
	{ offset: 0.08, opacity: 0.9 },
	{ offset: 0.26, opacity: 0 },
	{ offset: 0.74, opacity: 0 },
	{ offset: 0.92, opacity: 0.9 },
	{ offset: 1, opacity: 0 }
];

const waveKeyframes = {
	'0%': { transform: [{ scaleX: 0 }], opacity: 0 },
	'15%': { opacity: 1 },
	'70%': { opacity: 0.85 },
	'100%': { transform: [{ scaleX: 1 }], opacity: 0 }
};

const pulseKeyframes = {
	'0%': { opacity: 0.35 },
	'50%': { opacity: 1 },
	'100%': { opacity: 0.35 }
};

const fill = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const;

function Wave({ color, delay }: { color: string; delay: number }) {
	const gradient = `arcane-wave-${delay}`;
	return (
		<Animated.View
			style={[
				fill,
				{
					opacity: 0,
					animationName: waveKeyframes,
					animationDuration: waveDuration,
					animationDelay: delay,
					animationTimingFunction: waveEasing,
					animationIterationCount: 'infinite'
				}
			]}
		>
			<Svg width="100%" height="100%" viewBox="0 0 100 4" preserveAspectRatio="none">
				<Defs>
					<LinearGradient id={gradient} x1="0" y1="0" x2="1" y2="0">
						{waveStops.map(({ offset, opacity }) => (
							<Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
						))}
					</LinearGradient>
				</Defs>
				<Rect width="100" height="4" fill={`url(#${gradient})`} />
			</Svg>
		</Animated.View>
	);
}

function Waves({ color }: { color: string }) {
	const reduceMotion = useReduceMotion();
	if (reduceMotion)
		return (
			<Animated.View
				style={[
					fill,
					{
						backgroundColor: color,
						animationName: pulseKeyframes,
						animationDuration: waveDuration * 2,
						animationTimingFunction: 'ease-in-out',
						animationIterationCount: 'infinite'
					}
				]}
			/>
		);
	return waveDelays.map((delay) => <Wave key={delay} color={color} delay={delay} />);
}

export function ArcaneProgressBar({
	color,
	progress,
	height = 4
}: {
	color: string;
	progress?: number;
	height?: number;
}) {
	const reduceMotion = useReduceMotion();
	return (
		<View
			pointerEvents="none"
			accessibilityRole="progressbar"
			accessibilityValue={
				progress === undefined ? undefined : { min: 0, max: 100, now: Math.round(progress * 100) }
			}
			style={{
				height,
				borderRadius: height / 2,
				overflow: 'hidden',
				backgroundColor: withOpacity(color, 0.18)
			}}
		>
			{progress === undefined ? (
				<Waves color={color} />
			) : (
				<Animated.View
					style={[
						fill,
						{
							borderRadius: height / 2,
							backgroundColor: color,
							transform: [{ translateX: `${(progress - 1) * 100}%` }],
							transitionProperty: 'transform',
							transitionDuration: reduceMotion ? 0 : Motion.state.duration
						}
					]}
				/>
			)}
		</View>
	);
}
