import * as Haptics from 'expo-haptics';
import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { colors } from '@/theme/colors';

import { nearestIndex, type ChartPoint } from './chart-math';

const dotSize = 10;
const ringWidth = 2;
const ruleWidth = 1.5;

export function ChartScrubber({
	points,
	positions,
	tint,
	width,
	height,
	onScrub
}: {
	points: readonly ChartPoint[];
	positions: readonly { x: number; y: number }[];
	tint: string;
	width: number;
	height: number;
	onScrub: (point: ChartPoint | undefined) => void;
}) {
	const [selected, setSelected] = useState<number>();
	const notify = useEffectEvent((index: number | undefined) => {
		onScrub(index === undefined ? undefined : points[index]);
		if (index !== undefined) void Haptics.selectionAsync().catch(() => {});
	});
	useEffect(() => {
		notify(selected);
	}, [selected]);
	const scrubTo = (x: number) => {
		const offsets = positions.map((position) => position.x);
		setSelected(nearestIndex(offsets, x));
	};
	const release = () => setSelected(undefined);
	const scrub = () =>
		Gesture.Pan()
			.runOnJS(true)
			.onStart((event) => scrubTo(event.x))
			.onUpdate((event) => scrubTo(event.x))
			.onEnd(release);
	const drag = scrub().activeOffsetX([-4, 4]).failOffsetY([-12, 12]);
	const hold = scrub().activateAfterLongPress(150);
	const marker =
		(selected === undefined ? undefined : positions[selected]) ?? positions[positions.length - 1];

	return (
		<GestureDetector gesture={Gesture.Race(drag, hold)}>
			<View
				collapsable={false}
				style={{
					position: 'absolute',
					left: 0,
					top: 0,
					width,
					height,
					backgroundColor: '#00000001'
				}}
			>
				{marker && selected !== undefined ? (
					<View
						style={{
							position: 'absolute',
							left: marker.x - ruleWidth / 2,
							top: 0,
							width: ruleWidth,
							height,
							backgroundColor: colors.secondaryLabel
						}}
					/>
				) : null}
				{marker ? (
					<View
						style={{
							position: 'absolute',
							left: marker.x - dotSize / 2 - ringWidth,
							top: marker.y - dotSize / 2 - ringWidth,
							width: dotSize + ringWidth * 2,
							height: dotSize + ringWidth * 2,
							borderRadius: dotSize / 2 + ringWidth,
							borderWidth: ringWidth,
							borderColor: colors.secondarySystemGroupedBackground,
							backgroundColor: tint
						}}
					/>
				) : null}
			</View>
		</GestureDetector>
	);
}
