import { Pressable, Text, View } from 'react-native';

import { colors, systemColors, withOpacity } from '@/theme/colors';
import { m3Type } from '@/ui/components/type-scale';

import {
	columnHeights,
	columnRadius,
	columnWidth,
	type ColumnChartProps
} from './column-chart.types';

const valueHeight = 26;

export function ColumnChart({ columns, height, onSelect }: ColumnChartProps) {
	const heights = columnHeights(
		columns.map((column) => column.value),
		height
	);
	return (
		<View style={{ flexDirection: 'row', gap: 4 }}>
			{columns.map((column, index) => {
				const isEmpty = column.value <= 0;
				const barHeight = heights[index] ?? 0;
				const radius = Math.min(columnRadius, barHeight / 2);
				const isSelectable = onSelect !== undefined && !isEmpty;
				return (
					<Pressable
						key={column.id}
						onPress={() => onSelect?.(column.id)}
						disabled={!isSelectable}
						accessible
						accessibilityRole={isSelectable ? 'button' : undefined}
						accessibilityLabel={`${column.label} ${column.text}`}
						android_ripple={{ color: colors.separator as string, foreground: true }}
						style={{ flex: 1, gap: 6, borderRadius: 12, overflow: 'hidden' }}
					>
						<View
							style={{
								height: height + valueHeight,
								alignItems: 'center',
								justifyContent: 'flex-end',
								gap: 4
							}}
						>
							<Text
								numberOfLines={1}
								style={[
									m3Type.labelMedium,
									{ color: isEmpty ? colors.secondaryLabel : colors.label }
								]}
							>
								{column.text}
							</Text>
							<View
								style={{
									width: columnWidth,
									height: barHeight,
									borderTopLeftRadius: radius,
									borderTopRightRadius: radius,
									backgroundColor: isEmpty
										? withOpacity(systemColors.gray, 0.3)
										: systemColors[column.tint]
								}}
							/>
						</View>
						<Text
							numberOfLines={1}
							adjustsFontSizeToFit
							style={[m3Type.bodySmall, { color: colors.secondaryLabel, textAlign: 'center' }]}
						>
							{column.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}
