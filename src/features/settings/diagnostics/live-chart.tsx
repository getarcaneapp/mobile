import { useLayoutEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
	cancelAnimation,
	useAnimatedStyle,
	useSharedValue
} from 'react-native-reanimated';
import Svg, { Defs, Line, LinearGradient, Path, Stop } from 'react-native-svg';

import { nextInstanceKey } from '@/core/with-cleanup';
import { colors } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { animateTo } from '@/ui/components/motion-views';

import { monotonePath } from '@/features/containers/chart-path';

import { chartScale, liveWindow, type LivePoint, type LiveWindow } from './diagnostics-model';

const axisWidth = 58;
const slidePadding = 32;
const maxAnimatedStepMs = 5_000;
const edgeInset = 2;
const tickHeight = 14;

export type LiveChartProps = {
	points: readonly LivePoint[];
	tint: string;
	height: number;
	formatTick?: (value: number) => string;
};

export function LiveChart({ points, tint, height, formatTick }: LiveChartProps) {
	const [width, setWidth] = useState(0);
	const [gradientId] = useState(() => nextInstanceKey('live-chart'));
	const reduceMotion = useReduceMotion();
	const scale = chartScale(points.map((point) => point.value));
	const { start, length } = liveWindow(points);
	const plotWidth = Math.max(0, width - (formatTick ? axisWidth : 0));
	const canvasWidth = plotWidth + slidePadding;
	const inset = formatTick ? tickHeight / 2 : edgeInset;
	const y = (value: number) =>
		inset + (1 - (value - scale.low) / (scale.high - scale.low)) * Math.max(0, height - inset * 2);
	const plotted = points.map(
		(point) => [slidePadding + ((point.at - start) / length) * plotWidth, y(point.value)] as const
	);
	const first = plotted[0];
	const last = plotted.at(-1);
	const line = plotted.length > 1 ? monotonePath(plotted) : '';

	const shift = useSharedValue(0);
	const stretch = useSharedValue(1);
	const shown = useRef<LiveWindow | undefined>(undefined);
	useLayoutEffect(() => {
		const previous = shown.current;
		shown.current = { start, length };
		if (!previous || plotWidth === 0) return;
		const step = start + length - previous.start - previous.length;
		if (step === 0) return;
		cancelAnimation(shift);
		cancelAnimation(stretch);
		if (reduceMotion || step < 0 || step > maxAnimatedStepMs) {
			shift.set(0);
			stretch.set(1);
			return;
		}
		const moved = ((start - previous.start) / previous.length) * plotWidth;
		shift.set(Math.min(shift.get() + stretch.get() * moved, slidePadding));
		stretch.set(stretch.get() * (length / previous.length));
		shift.set(animateTo(Motion.chartScroll, 0));
		stretch.set(animateTo(Motion.chartScroll, 1));
	}, [start, length, plotWidth, reduceMotion, shift, stretch]);
	const slide = useAnimatedStyle(() => ({
		transform: [{ translateX: shift.value }, { scaleX: stretch.value }]
	}));

	return (
		<View
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
			style={{ height, flexDirection: 'row' }}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
		>
			{plotWidth > 0 ? (
				<View style={{ width: plotWidth, height, overflow: 'hidden' }}>
					{formatTick ? (
						<Svg width={plotWidth} height={height} style={{ position: 'absolute' }}>
							{scale.ticks.map((tick) => (
								<Line
									key={tick}
									x1={0}
									x2={plotWidth}
									y1={y(tick)}
									y2={y(tick)}
									stroke="#8E8E93"
									strokeOpacity={0.25}
									strokeWidth={0.5}
								/>
							))}
						</Svg>
					) : null}
					<Animated.View
						style={[
							{
								position: 'absolute',
								left: -slidePadding,
								width: canvasWidth,
								height,
								transformOrigin: [slidePadding, 0, 0]
							},
							slide
						]}
					>
						<Svg width={canvasWidth} height={height}>
							<Defs>
								<LinearGradient
									id={gradientId}
									x1="0"
									y1="0"
									x2="0"
									y2={height}
									gradientUnits="userSpaceOnUse"
								>
									<Stop offset="0" stopColor={tint} stopOpacity={0.24} />
									<Stop offset="1" stopColor={tint} stopOpacity={0} />
								</LinearGradient>
							</Defs>
							{line && first && last ? (
								<>
									<Path
										d={`${line} L${last[0]},${height} L${first[0]},${height} Z`}
										fill={`url(#${gradientId})`}
									/>
									<Path
										d={line}
										stroke={tint}
										strokeWidth={2}
										strokeLinecap="round"
										strokeLinejoin="round"
										fill="none"
									/>
								</>
							) : null}
						</Svg>
					</Animated.View>
				</View>
			) : null}
			{formatTick && plotWidth > 0 ? (
				<View style={{ width: axisWidth, height }}>
					{scale.ticks.map((tick) => (
						<Text
							key={tick}
							numberOfLines={1}
							allowFontScaling={false}
							style={{
								position: 'absolute',
								left: 8,
								right: 0,
								top: y(tick) - tickHeight / 2,
								fontSize: 10,
								lineHeight: tickHeight,
								color: colors.secondaryLabel,
								fontVariant: ['tabular-nums']
							}}
						>
							{formatTick(tick)}
						</Text>
					))}
				</View>
			) : null}
		</View>
	);
}
