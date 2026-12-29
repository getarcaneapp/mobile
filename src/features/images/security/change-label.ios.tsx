import { HStack, Text } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	font,
	foregroundStyle,
	monospacedDigit
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import { Image } from '@/ui/components/swiftui-image';

import type { ChangePresentation } from './security-overview-logic';

export function ChangeLabel({ change }: { change: ChangePresentation }) {
	return (
		<HStack
			spacing={2}
			modifiers={[accessibilityElement('ignore'), accessibilityLabel(change.spoken)]}
		>
			<Image
				systemName={change.systemImage as SFSymbol}
				modifiers={[
					font({ textStyle: 'caption', weight: 'semibold' }),
					foregroundStyle(change.color)
				]}
			/>
			<Text
				modifiers={[
					font({ textStyle: 'caption' }),
					monospacedDigit(),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' })
				]}
			>
				{change.amount}
			</Text>
		</HStack>
	);
}
