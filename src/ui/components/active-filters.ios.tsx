import { Button, HStack, ScrollView, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonStyle, font, padding } from '@expo/ui/swift-ui/modifiers';

import { Motion } from '@/theme/tokens';

import { useReduceMotion } from './accessibility';
import { motionAwareAnimation } from './swiftui-motion';
import { UnavailableView } from './unavailable-view';
import type { ActiveFilter } from './use-resource-filters';

export function ActiveFilters({ filters }: { filters: ActiveFilter[] }) {
	const reduceMotion = useReduceMotion();
	if (!filters.length) return null;
	return (
		<ScrollView axes="horizontal" showsIndicators={false}>
			<HStack
				spacing={8}
				modifiers={[
					padding({ vertical: 4 }),
					...motionAwareAnimation(Motion.press, filters.length, reduceMotion)
				]}
			>
				{filters.map(({ title, onPress }) => (
					<Button
						key={title}
						label={title}
						systemImage="xmark.circle.fill"
						onPress={onPress}
						modifiers={[
							buttonStyle('bordered'),
							font({ textStyle: 'subheadline' }),
							accessibilityLabel(`Remove filter: ${title}`)
						]}
					/>
				))}
			</HStack>
		</ScrollView>
	);
}

export function NoResourceResults({
	model
}: {
	model: { activeFilters: ActiveFilter[]; clearAction?: ActiveFilter };
}) {
	return (
		<VStack modifiers={[padding({ horizontal: 16 })]}>
			<ActiveFilters filters={model.activeFilters} />
			<UnavailableView
				title="No Results"
				systemImage="magnifyingglass"
				description="Nothing matches the current search or filter."
				actions={model.clearAction ? [model.clearAction] : []}
			/>
		</VStack>
	);
}
