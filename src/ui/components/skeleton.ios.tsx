import { Circle, Rectangle, RoundedRectangle, ZStack } from '@expo/ui/swift-ui';
import {
	Animation,
	animation,
	clipShape,
	foregroundStyle,
	frame,
	offset,
	onAppear,
	onGeometryChange
} from '@expo/ui/swift-ui/modifiers';
import { use, useState, type ReactNode } from 'react';

import { withOpacity } from '@/theme/colors';

import { useIsDark, useReduceMotion } from './accessibility';
import {
	SkeletonShimmerContext,
	shimmerPeriod,
	skeletonAlpha,
	skeletonBase,
	sweepColor,
	type SkeletonCircleProps,
	type SkeletonRectProps
} from './skeleton.types';

export function SkeletonShimmer({ children }: { children: ReactNode }) {
	const reduceMotion = useReduceMotion();
	return <SkeletonShimmerContext value={!reduceMotion}>{children}</SkeletonShimmerContext>;
}

const forever = 100_000;

function SkeletonFill({
	shape,
	cornerRadius = 4,
	width,
	height,
	fillOpacity = 0.18
}: {
	shape: 'roundedRectangle' | 'circle';
	cornerRadius?: number;
	width?: number;
	height: number;
	fillOpacity?: number;
}) {
	const shimmerActive = use(SkeletonShimmerContext);
	const isDark = useIsDark();
	const [layoutWidth, setLayoutWidth] = useState(0);
	const measured = width ?? layoutWidth;
	const [swept, setSwept] = useState(false);
	const fill = withOpacity(skeletonBase[isDark ? 'dark' : 'light'], skeletonAlpha(fillOpacity));
	const band = Math.max(measured * 0.45, 28);
	const sweep = sweepColor(isDark);

	return (
		<ZStack
			alignment="leading"
			modifiers={[
				width !== undefined
					? frame({ width, height })
					: frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }),
				...(width === undefined && shimmerActive
					? [onGeometryChange((size) => setLayoutWidth(size.width))]
					: []),
				clipShape(shape, cornerRadius)
			]}
		>
			{shape === 'circle' ? (
				<Circle modifiers={[foregroundStyle(fill)]} />
			) : (
				<RoundedRectangle cornerRadius={cornerRadius} modifiers={[foregroundStyle(fill)]} />
			)}
			{shimmerActive && measured > 0 ? (
				<Rectangle
					modifiers={[
						foregroundStyle({
							type: 'linearGradient',
							colors: ['#FFFFFF00', sweep, '#FFFFFF00'],
							startPoint: { x: 0, y: 0.5 },
							endPoint: { x: 1, y: 0.5 }
						}),
						frame({ width: band }),
						offset({ x: swept ? measured : -band }),
						animation(
							Animation.linear({ duration: shimmerPeriod }).repeat({
								repeatCount: forever,
								autoreverses: false
							}),
							swept
						),
						onAppear(() => setSwept(true))
					]}
				/>
			) : null}
		</ZStack>
	);
}

export function SkeletonRect({ width, height, cornerRadius = 4, fillOpacity }: SkeletonRectProps) {
	return (
		<SkeletonFill
			shape="roundedRectangle"
			width={width}
			height={height}
			cornerRadius={cornerRadius}
			fillOpacity={fillOpacity}
		/>
	);
}

export function SkeletonCircle({ size, fillOpacity }: SkeletonCircleProps) {
	return <SkeletonFill shape="circle" width={size} height={size} fillOpacity={fillOpacity} />;
}
