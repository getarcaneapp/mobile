import { HStack, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	monospacedDigit
} from '@expo/ui/swift-ui/modifiers';

import { Motion } from '@/theme/tokens';
import { SegmentDot, SegmentedBar } from '@/ui/charts/segmented-bar';

import { useReduceMotion } from './accessibility';
import { severitySegments, type SeverityBarProps } from './severity-bar.types';
import { motionAwareAnimation } from './swiftui-motion';

export function SeverityBar(props: SeverityBarProps) {
	const reduceMotion = useReduceMotion();
	const { segments, summary } = severitySegments(props);
	return (
		<VStack spacing={8} modifiers={[accessibilityElement('ignore'), accessibilityLabel(summary)]}>
			<SegmentedBar segments={segments} height={10} label={summary} />
			<HStack spacing={12}>
				{segments.map((segment) => (
					<VStack key={segment.id} spacing={2} modifiers={[frame({ maxWidth: Infinity })]}>
						<Text
							modifiers={[
								font({ textStyle: 'caption', weight: 'semibold' }),
								monospacedDigit(),
								foregroundStyle({
									type: 'hierarchical',
									style: segment.value > 0 ? 'primary' : 'secondary'
								}),
								contentTransition('numericText'),
								...motionAwareAnimation(Motion.state, segment.value, reduceMotion)
							]}
						>
							{segment.text}
						</Text>
						<HStack spacing={4}>
							<SegmentDot segment={segment} size={7} />
							<Text
								modifiers={[
									font({ textStyle: 'caption2' }),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' })
								]}
							>
								{segment.label}
							</Text>
						</HStack>
					</VStack>
				))}
			</HStack>
		</VStack>
	);
}
