import { HStack, RNHostView } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, frame } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { LineChart, type LineChartProps } from './line-chart';

export function LineChartSwiftUI({ label, ...props }: LineChartProps) {
	const { height } = props;
	return (
		<HStack
			modifiers={[
				frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }),
				label === undefined ? accessibilityHidden(true) : accessibilityLabel(label)
			]}
		>
			<RNHostView>
				<View style={{ flex: 1, height }}>
					<LineChart {...props} />
				</View>
			</RNHostView>
		</HStack>
	);
}
