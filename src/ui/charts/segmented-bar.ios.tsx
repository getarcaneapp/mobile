import {
	Capsule,
	Circle,
	HStack,
	Rectangle,
	Spacer,
	Text,
	VStack,
	ZStack
} from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityHidden,
	accessibilityLabel,
	clipped,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	monospacedDigit,
	onGeometryChange
} from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';

import { systemColors, withOpacity } from '@/theme/colors';
import { Motion } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { hashKey, motionAwareAnimation } from '@/ui/components/swiftui-motion';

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
	const reduceMotion = useReduceMotion();
	const [width, setWidth] = useState(0);
	const visible = segments.filter((segment) => segment.value > 0);
	const widths = segmentWidths(
		visible.map((segment) => segment.value),
		width
	);
	return (
		<ZStack
			alignment="leading"
			modifiers={[
				frame({ height }),
				accessibilityElement('ignore'),
				accessibilityLabel(label),
				...motionAwareAnimation(
					Motion.gauge,
					hashKey(widths.map((segment) => Math.round(segment)).join()),
					reduceMotion
				)
			]}
		>
			<Rectangle
				modifiers={[
					foregroundStyle('#00000000'),
					frame({ maxWidth: Infinity }),
					onGeometryChange((geometry) => setWidth(geometry.width))
				]}
			/>
			{width > 0 ? (
				<HStack
					spacing={segmentGap}
					modifiers={[frame({ width, height, alignment: 'leading' }), clipped()]}
				>
					{visible.length > 0 ? (
						visible.map((segment, index) => (
							<Capsule
								key={segment.id}
								modifiers={[
									foregroundStyle(segmentColor(segment)),
									frame({ width: widths[index] ?? 0 })
								]}
							/>
						))
					) : (
						<Capsule modifiers={[foregroundStyle('#8E8E9326')]} />
					)}
				</HStack>
			) : null}
		</ZStack>
	);
}

export function SegmentDot({ segment, size = 9 }: { segment: BarSegment; size?: number }) {
	return (
		<Circle
			modifiers={[
				foregroundStyle(segmentColor(segment)),
				frame({ width: size, height: size }),
				accessibilityHidden(true)
			]}
		/>
	);
}

export function SegmentLegend({ segments }: { segments: readonly BarSegment[] }) {
	const rows = segments.flatMap((_, index) =>
		index % 2 === 0 ? [segments.slice(index, index + 2)] : []
	);
	return (
		<VStack alignment="leading" spacing={8} modifiers={[accessibilityHidden(true)]}>
			{rows.map((row) => (
				<HStack key={row[0]?.id} spacing={16}>
					{row.map((segment) => (
						<HStack
							key={segment.id}
							spacing={6}
							modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}
						>
							<SegmentDot segment={segment} />
							<Text
								modifiers={[
									font({ textStyle: 'footnote' }),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
									lineLimit(1),
									minimumScaleFactor(0.8)
								]}
							>
								{segment.label}
							</Text>
							<Spacer minLength={4} />
							<Text
								modifiers={[
									font({ textStyle: 'footnote', weight: 'semibold' }),
									monospacedDigit(),
									lineLimit(1)
								]}
							>
								{segment.text}
							</Text>
						</HStack>
					))}
					{row.length === 1 ? <Spacer modifiers={[frame({ maxWidth: Infinity })]} /> : null}
				</HStack>
			))}
		</VStack>
	);
}
