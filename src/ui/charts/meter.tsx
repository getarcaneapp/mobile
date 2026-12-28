import { View } from 'react-native';

import { withOpacity } from '@/theme/colors';

export function Meter({
	fraction,
	tint,
	height = 4
}: {
	fraction: number;
	tint: string;
	height?: number;
}) {
	const clamped = Math.min(Math.max(fraction, 0), 1);
	return (
		<View
			importantForAccessibility="no-hide-descendants"
			accessibilityElementsHidden
			style={{
				height,
				borderRadius: height / 2,
				backgroundColor: withOpacity(tint, 0.18),
				overflow: 'hidden'
			}}
		>
			<View
				style={{
					width: `${clamped * 100}%`,
					height,
					borderRadius: height / 2,
					backgroundColor: tint
				}}
			/>
		</View>
	);
}
