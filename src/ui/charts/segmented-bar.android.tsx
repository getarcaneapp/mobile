import { useState } from 'react';
import { Text, View } from 'react-native';

import { colors, systemColors, withOpacity } from '@/theme/colors';
import { m3Type } from '@/ui/components/type-scale';

import {
	segmentGap,
	segmentSummary,
	segmentWidths,
	type BarSegment,
	type SegmentedBarProps
} from './segmented-bar.types';

const segmentColor = (segment: BarSegment) =>
	withOpacity(systemColors[segment.tint], segment.opacity ?? 1);

export function SegmentedBar({
	segments,
	height = 12,
	label = segmentSummary(segments)
}: SegmentedBarProps) {
	const [width, setWidth] = useState(0);
	const visible = segments.filter((segment) => segment.value > 0);
	const widths = segmentWidths(
		visible.map((segment) => segment.value),
		width
	);
	return (
		<View
			accessible
			accessibilityLabel={label}
			onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
			style={{ height, flexDirection: 'row', gap: segmentGap }}
		>
			{visible.length > 0 ? (
				visible.map((segment, index) => (
					<View
						key={segment.id}
						style={{
							width: widths[index] ?? 0,
							height,
							borderRadius: height / 2,
							backgroundColor: segmentColor(segment)
						}}
					/>
				))
			) : (
				<View style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: '#8E8E9326' }} />
			)}
		</View>
	);
}

export function SegmentDot({ segment, size = 10 }: { segment: BarSegment; size?: number }) {
	return (
		<View
			style={{
				width: size,
				height: size,
				borderRadius: size / 2,
				backgroundColor: segmentColor(segment)
			}}
		/>
	);
}

export function SegmentLegend({ segments }: { segments: readonly BarSegment[] }) {
	return (
		<View
			importantForAccessibility="no-hide-descendants"
			style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: 8 }}
		>
			{segments.map((segment) => (
				<View key={segment.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
					<SegmentDot segment={segment} />
					<Text style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}>{segment.label}</Text>
					<Text
						style={[m3Type.labelMedium, { color: colors.label, fontVariant: ['tabular-nums'] }]}
					>
						{segment.text}
					</Text>
				</View>
			))}
		</View>
	);
}
