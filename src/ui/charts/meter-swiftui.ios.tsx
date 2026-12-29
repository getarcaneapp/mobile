import { HStack, RNHostView } from '@expo/ui/swift-ui';
import { accessibilityHidden, frame } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';

import { Meter } from './meter';

export function MeterSwiftUI({
	fraction,
	tint,
	height = 4
}: {
	fraction: number;
	tint: string;
	height?: number;
}) {
	return (
		<HStack
			modifiers={[
				frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }),
				accessibilityHidden(true)
			]}
		>
			<RNHostView>
				<View style={{ flex: 1, height }}>
					<Meter fraction={fraction} tint={tint} height={height} />
				</View>
			</RNHostView>
		</HStack>
	);
}
