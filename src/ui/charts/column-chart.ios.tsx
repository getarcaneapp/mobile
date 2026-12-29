import { Button, HStack, Spacer, Text, UnevenRoundedRectangle, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	shapes
} from '@expo/ui/swift-ui/modifiers';

import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { motionAwareAnimation } from '@/ui/components/swiftui-motion';

import {
	columnHeights,
	columnRadius,
	columnWidth,
	type ColumnChartProps
} from './column-chart.types';
import type { BarSegment } from './segmented-bar.types';

const valueHeight = 26;

function Column({
	column,
	barHeight,
	height
}: {
	column: BarSegment;
	barHeight: number;
	height: number;
}) {
	const reduceMotion = useReduceMotion();
	const isEmpty = column.value <= 0;
	const radius = Math.min(columnRadius, barHeight / 2);
	return (
		<VStack
			spacing={6}
			modifiers={[
				frame({ maxWidth: Infinity }),
				contentShape(shapes.rectangle()),
				accessibilityElement('ignore'),
				accessibilityLabel(`${column.label} ${column.text}`)
			]}
		>
			<VStack
				spacing={4}
				modifiers={[
					frame({ height: height + valueHeight }),
					...motionAwareAnimation(Motion.gauge, Math.round(barHeight), reduceMotion)
				]}
			>
				<Spacer minLength={0} />
				<Text
					modifiers={[
						font({ textStyle: 'footnote', design: 'rounded', weight: 'semibold' }),
						foregroundStyle({
							type: 'hierarchical',
							style: isEmpty ? 'secondary' : 'primary'
						}),
						lineLimit(1),
						minimumScaleFactor(0.7),
						contentTransition(reduceMotion ? 'identity' : 'numericText')
					]}
				>
					{column.text}
				</Text>
				<UnevenRoundedRectangle
					topLeadingRadius={radius}
					topTrailingRadius={radius}
					bottomLeadingRadius={0}
					bottomTrailingRadius={0}
					modifiers={[
						foregroundStyle(
							isEmpty ? withOpacity(systemColors.gray, 0.3) : systemColors[column.tint]
						),
						frame({ width: columnWidth, height: barHeight })
					]}
				/>
			</VStack>
			<Text
				modifiers={[
					font({ textStyle: 'caption' }),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
					lineLimit(1),
					minimumScaleFactor(0.7)
				]}
			>
				{column.label}
			</Text>
		</VStack>
	);
}

export function ColumnChart({ columns, height, onSelect }: ColumnChartProps) {
	const heights = columnHeights(
		columns.map((column) => column.value),
		height
	);
	return (
		<HStack alignment="bottom" spacing={4}>
			{columns.map((column, index) => {
				const content = <Column column={column} barHeight={heights[index] ?? 0} height={height} />;
				return onSelect && column.value > 0 ? (
					<Button
						key={column.id}
						onPress={() => onSelect(column.id)}
						modifiers={[buttonStyle('plain'), accessibilityLabel(`${column.label} ${column.text}`)]}
					>
						{content}
					</Button>
				) : (
					<HStack key={column.id}>{content}</HStack>
				);
			})}
		</HStack>
	);
}
