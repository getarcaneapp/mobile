import { Pressable, ScrollView, Text } from 'react-native';
import Animated, { LinearTransition, ReduceMotion } from 'react-native-reanimated';

import { Motion } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { m3 } from './material-colors';
import { m3Type } from './type-scale';
import type { ActiveFilter } from './use-resource-filters';

const chipLayout = LinearTransition.duration(Motion.state.duration).reduceMotion(
	ReduceMotion.System
);

export function ActiveFilters({ filters }: { filters: ActiveFilter[] }) {
	if (!filters.length) return null;
	return (
		<ScrollView
			horizontal
			showsHorizontalScrollIndicator={false}
			style={{ flexGrow: 0 }}
			contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 4, gap: 8 }}
		>
			{filters.map(({ title, onPress }) => (
				<Animated.View key={title} layout={chipLayout}>
					<Pressable
						accessibilityRole="button"
						hitSlop={4}
						accessibilityLabel={`Remove filter: ${title}`}
						onPress={onPress}
						android_ripple={{ color: m3.outline }}
						style={{
							flexDirection: 'row',
							alignItems: 'center',
							gap: 8,
							backgroundColor: m3.secondaryContainer,
							borderRadius: 8,
							paddingHorizontal: 12,
							minHeight: 40,
							overflow: 'hidden'
						}}
					>
						<Text style={[m3Type.labelLarge, { color: m3.onSecondaryContainer }]}>{title}</Text>
						<Icon name="xmark" size={18} color={m3.onSecondaryContainer} />
					</Pressable>
				</Animated.View>
			))}
		</ScrollView>
	);
}
