import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityElement,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	contentTransition,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	minimumScaleFactor,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';

import { Motion } from '@/theme/tokens';
import { DisclosureChevron } from '@/ui/settings-row';

import { useReduceMotion } from './accessibility';
import {
	valueSuffix,
	type BigValueProps,
	type GlanceCardHeaderProps,
	type GlanceCardProps
} from './glance-card.types';
import { Image } from './swiftui-image';
import { hashKey, motionAwareAnimation } from './swiftui-motion';
import { DashboardCardBackground } from './swiftui-surfaces';

export function GlanceCard({ children, onPress, label }: GlanceCardProps) {
	const card = (
		<DashboardCardBackground>
			<VStack
				alignment="leading"
				spacing={12}
				modifiers={[
					padding({ all: 16 }),
					frame({ maxWidth: Infinity, alignment: 'leading' }),
					contentShape(shapes.rectangle())
				]}
			>
				{children}
			</VStack>
		</DashboardCardBackground>
	);
	if (!onPress) return card;
	return (
		<Button
			onPress={onPress}
			modifiers={[buttonStyle('plain'), ...(label ? [accessibilityLabel(label)] : [])]}
		>
			{card}
		</Button>
	);
}

export function GlanceCardHeader({
	title,
	systemImage,
	tint,
	accessory,
	showsChevron = false
}: GlanceCardHeaderProps & { showsChevron?: boolean }) {
	return (
		<HStack spacing={6} modifiers={[contentShape(shapes.rectangle())]}>
			<Image
				systemName={systemImage}
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					foregroundStyle(tint),
					frame({ width: 20, height: 20 })
				]}
			/>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					lineLimit(1),
					minimumScaleFactor(0.75)
				]}
			>
				{title}
			</Text>
			<Spacer minLength={4} />
			{accessory}
			{showsChevron ? <DisclosureChevron /> : null}
		</HStack>
	);
}

export function BigValue(props: BigValueProps) {
	const { value, size = 'card' } = props;
	const reduceMotion = useReduceMotion();
	const suffix = valueSuffix(props);
	return (
		<HStack
			alignment="firstTextBaseline"
			spacing={4}
			modifiers={[
				accessibilityElement('ignore'),
				accessibilityLabel(`${value.amount} ${suffix}`.trim())
			]}
		>
			<Text
				modifiers={[
					font({
						textStyle: size === 'page' ? 'largeTitle' : 'title',
						design: 'rounded',
						weight: 'semibold'
					}),
					foregroundStyle({ type: 'hierarchical', style: 'primary' }),
					lineLimit(1),
					minimumScaleFactor(0.6),
					contentTransition(reduceMotion ? 'identity' : 'numericText'),
					...motionAwareAnimation(Motion.state, hashKey(value.amount), reduceMotion)
				]}
			>
				{value.amount}
			</Text>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', design: 'rounded', weight: 'semibold' }),
					foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
					lineLimit(1)
				]}
			>
				{suffix || ' '}
			</Text>
		</HStack>
	);
}
