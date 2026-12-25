import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { G, Line, Path } from 'react-native-svg';

import { colors } from '@/theme/colors';

import { monotonePath } from './chart-path';
import { statsAxisLabel, type StatsAxisUnit } from './container-stats-frame';

export type ChartSeries = { values: number[]; color: string; fillOpacity?: number };

export function niceTicks(maximum: number, count = 4): number[] {
	if (!(maximum > 0) || !Number.isFinite(maximum)) return [0, 1];
	const rough = maximum / count;
	const magnitude = 10 ** Math.floor(Math.log10(rough));
	const step =
		[1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
	const ticks: number[] = [];
	for (let value = 0; value < maximum + step * 0.999; value += step)
		ticks.push(Number(value.toPrecision(12)));
	return ticks;
}

const round = (value: number) => Math.round(value * 10) / 10;

export function StatsLineChart({
	series,
	unit,
	height = 140
}: {
	series: ChartSeries[];
	unit: StatsAxisUnit;
	height?: number;
}) {
	const [width, setWidth] = useState(0);
	const maximum = Math.max(0, ...series.flatMap((s) => s.values));
	const ticks = niceTicks(maximum);
	const top = ticks[ticks.length - 1] || 1;
	const labels = ticks.map((tick) => statsAxisLabel(tick, ticks[1] ?? 0, unit));
	const axisWidth = Math.max(34, Math.max(...labels.map((label) => label.length)) * 6 + 10);
	const plotWidth = Math.max(width - axisWidth, 0);
	const y = (value: number) =>
		height - (Math.min(Math.max(value, 0), top) / top) * (height - 6) - 1;

	return (
		<View
			style={{ height, flexDirection: 'row' }}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
		>
			<View style={{ width: axisWidth, height }}>
				{ticks.map((tick, index) => (
					<Text
						key={tick}
						numberOfLines={1}
						style={{
							position: 'absolute',
							top: y(tick) - 7,
							right: 6,
							fontSize: 10,
							color: colors.secondaryLabel,
							fontVariant: ['tabular-nums']
						}}
					>
						{labels[index]}
					</Text>
				))}
			</View>
			{plotWidth > 0 ? (
				<Svg width={plotWidth} height={height}>
					{ticks.map((tick) => (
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
					{series.map((s) => {
						const count = s.values.length;
						const points = s.values.map((value, i): [number, number] => [
							count <= 1 ? 0 : (i / (count - 1)) * plotWidth,
							y(value)
						]);
						const line = monotonePath(points);
						const last = points[points.length - 1];
						return (
							<G key={s.color}>
								{s.fillOpacity && last ? (
									<Path
										d={`${line} L${round(last[0])},${height} L0,${height} Z`}
										fill={s.color}
										fillOpacity={s.fillOpacity}
									/>
								) : null}
								<Path
									d={line}
									stroke={s.color}
									strokeWidth={2}
									fill="none"
									strokeLinejoin="round"
									strokeLinecap="round"
								/>
							</G>
						);
					})}
				</Svg>
			) : null}
		</View>
	);
}
