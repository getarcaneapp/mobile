import { View } from 'react-native';
import Animated, { cubicBezier } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';

import { useReduceMotion } from './accessibility';

const tintOpacity = 0.16;
const crestOpacity = 0.36;
const progressOpacity = 0.34;

const waveDuration = 1800;
const waveDelays = [0, 600, 1200];
const waveEasing = cubicBezier(0.2, 0.6, 0.35, 1);

const crestWidth = 0.56;
const crestTravel = 0.46;
const crestSteps = 12;
const progressFeather = 0.14;

const crestStops = Array.from({ length: crestSteps + 1 }, (_, step) => {
	const offset = step / crestSteps;
	return { offset, opacity: crestOpacity * Math.sin(Math.PI * offset) ** 2 };
});

const crestKeyframes = (direction: 1 | -1) => ({
	'0%': { transform: [{ translateX: '0%' as const }], opacity: 0 },
	'15%': { opacity: 1 },
	'70%': { opacity: 0.85 },
	'100%': {
		transform: [{ translateX: `${(direction * crestTravel * 100) / crestWidth}%` as const }],
		opacity: 0
	}
});

const crests = [
	{ id: 'left', keyframes: crestKeyframes(-1) },
	{ id: 'right', keyframes: crestKeyframes(1) }
];

const pulseKeyframes = {
	'0%': { opacity: 0.35 },
	'50%': { opacity: 1 },
	'100%': { opacity: 0.35 }
};

const fill = { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 } as const;

function HorizontalGradient({
	id,
	color,
	stops
}: {
	id: string;
	color: string;
	stops: readonly { offset: number; opacity: number }[];
}) {
	return (
		<Svg width="100%" height="100%" viewBox="0 0 100 10" preserveAspectRatio="none">
			<Defs>
				<LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
					{stops.map(({ offset, opacity }) => (
						<Stop key={offset} offset={offset} stopColor={color} stopOpacity={opacity} />
					))}
				</LinearGradient>
			</Defs>
			<Rect width="100" height="10" fill={`url(#${id})`} />
		</Svg>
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
						backgroundColor: withOpacity(color, progressOpacity),
						animationName: pulseKeyframes,
						animationDuration: waveDuration * 2,
						animationTimingFunction: 'ease-in-out',
						animationIterationCount: 'infinite'
					}
				]}
			/>
		);
	return waveDelays.flatMap((delay) =>
		crests.map(({ id, keyframes }) => (
			<Animated.View
				key={`${id}-${delay}`}
				style={{
					position: 'absolute',
					top: 0,
					bottom: 0,
					left: `${(1 - crestWidth) * 50}%`,
					width: `${crestWidth * 100}%`,
					opacity: 0,
					animationName: keyframes,
					animationDuration: waveDuration,
					animationDelay: delay,
					animationTimingFunction: waveEasing,
					animationIterationCount: 'infinite'
				}}
			>
				<HorizontalGradient id="arcane-crest" color={color} stops={crestStops} />
			</Animated.View>
		))
	);
}

const progressWidth = 1 + progressFeather;
const progressStops = [
	{ offset: 0, opacity: progressOpacity * 0.7 },
	{ offset: 1 / progressWidth, opacity: progressOpacity },
	{ offset: (1 + progressFeather * 0.5) / progressWidth, opacity: progressOpacity * 0.4 },
	{ offset: 1, opacity: 0 }
];

function Progress({ color, progress }: { color: string; progress: number }) {
	const reduceMotion = useReduceMotion();
	return (
		<Animated.View
			style={{
				position: 'absolute',
				top: 0,
				bottom: 0,
				left: 0,
				width: `${progressWidth * 100}%`,
				transform: [{ translateX: `${((progress - 1) * 100) / progressWidth}%` }],
				transitionProperty: 'transform',
				transitionDuration: reduceMotion ? 0 : Motion.state.duration
			}}
		>
			<HorizontalGradient id="arcane-progress" color={color} stops={progressStops} />
		</Animated.View>
	);
}

export type ArcaneProgressFillProps = {
	color: string;
	progress?: number;
	isRunning: boolean;
};

export function ArcaneProgressFill({ color, progress, isRunning }: ArcaneProgressFillProps) {
	return (
		<View
			pointerEvents="none"
			accessibilityRole={isRunning ? 'progressbar' : undefined}
			accessibilityValue={
				isRunning && progress !== undefined
					? { min: 0, max: 100, now: Math.round(progress * 100) }
					: undefined
			}
			style={[fill, { overflow: 'hidden', backgroundColor: withOpacity(color, tintOpacity) }]}
		>
			{!isRunning ? null : progress === undefined ? (
				<Waves color={color} />
			) : (
				<Progress color={color} progress={progress} />
			)}
		</View>
	);
}
