import { useLayoutEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, {
	cancelAnimation,
	useAnimatedStyle,
	useSharedValue
} from 'react-native-reanimated';
import Svg, { Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { nextInstanceKey } from '@/core/with-cleanup';
import { colors } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { animateTo } from '@/ui/components/motion-views';

import {
	chartScale,
	chartWindow,
	lineFillOpacity,
	timeLabels,
	type ChartDomain,
	type ChartLine,
	type ChartPoint,
	type ChartWindow,
	type ChartZone
} from './chart-math';
import { monotonePath } from './chart-path';
import { ChartScrubber } from './chart-scrubber';

const slidePadding = 32;
const maxAnimatedStepMs = 5_000;
const edgeInset = 2;
const tickHeight = 14;
const timeHeight = 18;
const axisGap = 8;
const scrubAxisGap = 14;
const timeLabelWidth = 60;

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });

export type LineChartProps = {
	lines: readonly ChartLine[];
	height: number;
	domain?: ChartDomain;
	formatTick?: (value: number, step: number) => string;
	zones?: readonly ChartZone[];
	liveWindowMs?: number;
	showsTime?: boolean;
	formatTime?: (timestamp: number) => string;
	onScrub?: (point: ChartPoint | undefined) => void;
	label?: string;
};

export function LineChart({
	lines,
	height,
	domain = 'zero',
	formatTick,
	zones,
	liveWindowMs,
	showsTime = false,
	formatTime = (timestamp) => timeFormat.format(timestamp),
	onScrub,
	label
}: LineChartProps) {
	const [width, setWidth] = useState(0);
	const [gradientId] = useState(() => nextInstanceKey('line-chart'));
	const reduceMotion = useReduceMotion();
	const drawn = lines.map((line) => ({
		...line,
		points: line.points.filter((point) => Number.isFinite(point.value))
	}));
	const scale = chartScale(
		drawn.flatMap((line) => line.points.map((point) => point.value)),
		domain
	);
	const { start, length } = chartWindow(drawn, liveWindowMs);
	const axis = zones
		? zones.map((zone) => ({ value: (zone.low + zone.high) / 2, text: zone.label }))
		: formatTick
			? scale.ticks.map((tick) => ({ value: tick, text: formatTick(tick, scale.step) }))
			: [];
	const gridlines = zones
		? [...new Set(zones.flatMap((zone) => [zone.low, zone.high]))]
		: formatTick
			? scale.ticks
			: [];
	const labelGap = onScrub ? scrubAxisGap : axisGap;
	const axisWidth =
		axis.length > 0 ? Math.max(...axis.map((entry) => entry.text.length)) * 6 + 6 + labelGap : 0;
	const plotWidth = Math.max(0, width - axisWidth);
	const plotHeight = height - (showsTime ? timeHeight : 0);
	const canvasWidth = plotWidth + slidePadding;
	const inset = formatTick && !zones ? tickHeight / 2 : edgeInset;
	const y = (value: number) => {
		const fraction = (value - scale.low) / (scale.high - scale.low);
		return inset + (1 - Math.min(Math.max(fraction, 0), 1)) * (plotHeight - inset * 2);
	};
	const x = (timestamp: number) => ((timestamp - start) / length) * plotWidth;
	const fillOpacity = zones ? 0 : lineFillOpacity(drawn.length);

	const shift = useSharedValue(0);
	const stretch = useSharedValue(1);
	const shown = useRef<ChartWindow | undefined>(undefined);
	const isLive = liveWindowMs !== undefined;
	useLayoutEffect(() => {
		const previous = shown.current;
		shown.current = { start, length };
		if (!previous || plotWidth === 0) return;
		const step = start + length - previous.start - previous.length;
		if (step === 0 && length === previous.length) return;
		cancelAnimation(shift);
		cancelAnimation(stretch);
		if (!isLive || reduceMotion || step <= 0 || step > maxAnimatedStepMs) {
			shift.set(0);
			stretch.set(1);
			return;
		}
		const moved = ((start - previous.start) / previous.length) * plotWidth;
		shift.set(Math.min(shift.get() + stretch.get() * moved, slidePadding));
		stretch.set(stretch.get() * (length / previous.length));
		shift.set(animateTo(Motion.chartScroll, 0));
		stretch.set(animateTo(Motion.chartScroll, 1));
	}, [start, length, plotWidth, isLive, reduceMotion, shift, stretch]);
	const slide = useAnimatedStyle(() => ({
		transform: [{ translateX: shift.value }, { scaleX: stretch.value }]
	}));

	return (
		<View
			accessible={label !== undefined}
			accessibilityLabel={label}
			importantForAccessibility={label === undefined ? 'no-hide-descendants' : 'yes'}
			accessibilityElementsHidden={label === undefined}
			style={{ height }}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
		>
			{plotWidth > 0 ? (
				<View style={{ width: plotWidth, height: plotHeight, overflow: 'hidden' }}>
					{gridlines.length > 0 ? (
						<Svg width={plotWidth} height={plotHeight} style={{ position: 'absolute' }}>
							{zones?.map((zone) => (
								<Rect
									key={zone.label}
									x={0}
									y={y(zone.high)}
									width={plotWidth}
									height={y(zone.low) - y(zone.high)}
									fill={zone.tint}
									fillOpacity={0.12}
								/>
							))}
							{gridlines.map((tick) => (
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
								height: plotHeight,
								transformOrigin: [slidePadding, 0, 0]
							},
							slide
						]}
					>
						<Svg width={canvasWidth} height={plotHeight}>
							{drawn.map((line, index) => {
								const plotted = line.points.map(
									(point) => [slidePadding + x(point.timestamp), y(point.value)] as const
								);
								const first = plotted[0];
								const last = plotted.at(-1);
								if (!first || !last || first === last) return null;
								const path = monotonePath(plotted);
								const baseline = y(scale.low);
								const peak = plotted.reduce((top, point) => Math.min(top, point[1]), baseline);
								return (
									<G key={line.id}>
										{fillOpacity > 0 ? (
											<>
												<Defs>
													<LinearGradient
														id={`${gradientId}-${index}`}
														x1="0"
														y1={peak}
														x2="0"
														y2={baseline}
														gradientUnits="userSpaceOnUse"
													>
														<Stop offset="0" stopColor={line.tint} stopOpacity={fillOpacity} />
														<Stop offset="1" stopColor={line.tint} stopOpacity={0} />
													</LinearGradient>
												</Defs>
												<Path
													d={`${path} L${last[0]},${baseline} L${first[0]},${baseline} Z`}
													fill={`url(#${gradientId}-${index})`}
												/>
											</>
										) : null}
										<Path
											d={path}
											stroke={line.tint}
											strokeWidth={2}
											strokeLinecap="round"
											strokeLinejoin="round"
											fill="none"
										/>
									</G>
								);
							})}
						</Svg>
					</Animated.View>
				</View>
			) : null}
			{onScrub && plotWidth > 0 && drawn[0] ? (
				<ChartScrubber
					points={drawn[0].points}
					positions={drawn[0].points.map((point) => ({ x: x(point.timestamp), y: y(point.value) }))}
					tint={drawn[0].tint}
					width={plotWidth}
					height={plotHeight}
					onScrub={onScrub}
				/>
			) : null}
			{plotWidth > 0
				? axis.map(({ value, text }) => (
						<Text
							key={value}
							numberOfLines={1}
							allowFontScaling={false}
							style={{
								position: 'absolute',
								left: plotWidth + labelGap,
								right: 0,
								top: y(value) - tickHeight / 2,
								fontSize: 10,
								lineHeight: tickHeight,
								color: colors.secondaryLabel,
								fontVariant: ['tabular-nums']
							}}
						>
							{text}
						</Text>
					))
				: null}
			{showsTime && plotWidth > 0
				? timeLabels({ start, length }, formatTime).map((time) => (
						<Text
							key={time.fraction}
							numberOfLines={1}
							allowFontScaling={false}
							style={{
								position: 'absolute',
								left: time.fraction * plotWidth - timeLabelWidth / 2,
								width: timeLabelWidth,
								top: plotHeight + 4,
								fontSize: 10,
								lineHeight: tickHeight,
								textAlign: 'center',
								color: colors.secondaryLabel
							}}
						>
							{time.text}
						</Text>
					))
				: null}
		</View>
	);
}
