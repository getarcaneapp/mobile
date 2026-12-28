import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { withOpacity } from '@/theme/colors';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export function RingShape({
	value,
	tint,
	size,
	lineWidth
}: {
	value: SharedValue<number>;
	tint: string;
	size: number;
	lineWidth: number;
}) {
	const center = size / 2;
	const radius = (size - lineWidth) / 2;
	const circumference = 2 * Math.PI * radius;
	const arc = useAnimatedProps(() => {
		const fraction = Math.min(Math.max(value.value, 0), 1);
		return {
			strokeDashoffset: circumference * (1 - fraction),
			strokeOpacity: fraction > 0 ? 1 : 0
		};
	});
	return (
		<Svg
			width={size}
			height={size}
			accessibilityElementsHidden
			importantForAccessibility="no-hide-descendants"
		>
			<Circle
				cx={center}
				cy={center}
				r={radius}
				stroke={withOpacity(tint, 0.18)}
				strokeWidth={lineWidth}
				fill="none"
			/>
			<AnimatedCircle
				cx={center}
				cy={center}
				r={radius}
				stroke={tint}
				strokeWidth={lineWidth}
				strokeLinecap="round"
				fill="none"
				strokeDasharray={`${circumference} ${circumference}`}
				animatedProps={arc}
				transform={`rotate(-90 ${center} ${center})`}
			/>
		</Svg>
	);
}
