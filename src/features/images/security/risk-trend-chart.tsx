import { useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { monotonePath } from '@/features/containers/chart-path';
import { colors } from '@/theme/colors';

const ticks = [0, 25, 50, 75, 100];

export function RiskTrendChart({
	values,
	color,
	height = 130
}: {
	values: number[];
	color: string;
	height?: number;
}) {
	const [width, setWidth] = useState(0);
	const axisWidth = 28;
	const plotWidth = Math.max(width - axisWidth, 0);
	const inset = 1;
	const y = (value: number) =>
		inset + (1 - Math.min(Math.max(value, 0), 100) / 100) * (height - inset * 2);
	const count = values.length;
	const points = values.map((value, i): [number, number] => [
		count <= 1 ? 0 : (i / (count - 1)) * plotWidth,
		y(value)
	]);
	const line = monotonePath(points);
	const last = points[points.length - 1];
	const baseline = y(0);

	return (
		<View
			style={{ height, flexDirection: 'row' }}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
		>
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
					{last ? (
						<Path
							d={`${line} L${last[0]},${baseline} L0,${baseline} Z`}
							fill={color}
							fillOpacity={0.14}
						/>
					) : null}
					<Path
						d={line}
						stroke={color}
						strokeWidth={2}
						fill="none"
						strokeLinejoin="round"
						strokeLinecap="round"
					/>
				</Svg>
			) : null}
			<View style={{ width: axisWidth, height }}>
				{ticks.map((tick) => (
					<Text
						key={tick}
						style={{
							position: 'absolute',
							top: y(tick) - 7,
							left: 6,
							fontSize: 10,
							color: colors.secondaryLabel,
							fontVariant: ['tabular-nums']
						}}
					>
						{String(tick)}
					</Text>
				))}
			</View>
		</View>
	);
}
