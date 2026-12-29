import { Button, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityHidden,
	accessibilityLabel,
	background,
	buttonStyle,
	contentShape,
	contentTransition,
	dynamicTypeSize,
	font,
	foregroundStyle,
	frame,
	monospacedDigit,
	padding,
	shapes
} from '@expo/ui/swift-ui/modifiers';
import { NativeTabs } from 'expo-router/native-tabs';

import { useAccentColor } from '@/theme/accent';
import { systemColors, withOpacity } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { Image } from '@/ui/components/swiftui-image';
import { Host } from '@/ui/host';

import { useReduceMotion } from './accessibility';
import { formatRemaining, useRemainingSeconds, type DemoBannerProps } from './demo-banner.types';
import { glassEffectCompat } from './swiftui-surfaces';
import { motionAwareAnimation } from './swiftui-motion';

type DemoProps = Omit<DemoBannerProps, 'placement'>;

function Countdown({ endsAt, isProminent = false }: { endsAt: number; isProminent?: boolean }) {
	const reduceMotion = useReduceMotion();
	const remaining = useRemainingSeconds(endsAt);
	const isLowTime = remaining < 60;
	return (
		<Text
			modifiers={[
				font(
					isProminent ? { textStyle: 'subheadline', weight: 'semibold' } : { textStyle: 'caption' }
				),
				monospacedDigit(),
				foregroundStyle(
					isLowTime
						? systemColors.orange
						: { type: 'hierarchical', style: isProminent ? 'primary' : 'secondary' }
				),
				contentTransition('numericText', { countsDown: true }),
				...motionAwareAnimation(Motion.state, isLowTime, reduceMotion)
			]}
		>
			{formatRemaining(remaining)}
		</Text>
	);
}

function DemoStatus({ endsAt }: { endsAt: number }) {
	const brand = useAccentColor();
	return (
		<>
			<Image
				systemName="sparkles"
				modifiers={[
					font({ size: 15, weight: 'semibold' }),
					foregroundStyle(brand),
					frame({ width: 28, height: 28 }),
					background(withOpacity(brand, 0.12), shapes.circle()),
					accessibilityHidden(true)
				]}
			/>
			<VStack alignment="leading" spacing={1}>
				<Text
					modifiers={[
						font({ textStyle: 'subheadline', weight: 'semibold' }),
						foregroundStyle('primary')
					]}
				>
					Demo Mode
				</Text>
				<Countdown endsAt={endsAt} />
			</VStack>
		</>
	);
}

function EndButton({ onEnd, isRaised }: { onEnd: () => void; isRaised: boolean }) {
	const brand = useAccentColor();
	return (
		<Button onPress={onEnd} modifiers={[buttonStyle('plain'), accessibilityLabel('End Demo')]}>
			<Text
				modifiers={[
					font({ textStyle: 'subheadline', weight: 'semibold' }),
					foregroundStyle(brand),
					...(isRaised
						? [
								padding({ horizontal: 14, vertical: 7 }),
								glassEffectCompat({ tint: withOpacity(brand, 0.18), shape: 'capsule' })
							]
						: []),
					frame({ minWidth: 44, minHeight: 44 }),
					contentShape(shapes.rectangle())
				]}
			>
				End
			</Text>
		</Button>
	);
}

function DemoAccessory({ endsAt, onEnd }: DemoProps) {
	const isInline = NativeTabs.BottomAccessory.usePlacement() === 'inline';
	return (
		<Host style={{ flex: 1 }} modifiers={[dynamicTypeSize({ max: 'xxLarge' })]}>
			<HStack
				spacing={10}
				modifiers={[
					padding({ leading: isInline ? 18 : 14, trailing: 8 }),
					frame({ maxWidth: Infinity, maxHeight: Infinity })
				]}
			>
				{isInline ? <Countdown endsAt={endsAt} isProminent /> : <DemoStatus endsAt={endsAt} />}
				<Spacer minLength={4} />
				<EndButton onEnd={onEnd} isRaised={false} />
			</HStack>
		</Host>
	);
}

function DemoCard({ endsAt, onEnd }: DemoProps) {
	return (
		<Host matchContents={{ vertical: true }} style={{ width: '100%' }}>
			<HStack
				spacing={12}
				modifiers={[
					padding({ horizontal: 12, vertical: 10 }),
					glassEffectCompat({ shape: 'roundedRectangle', cornerRadius: Radius.card }),
					padding({ horizontal: 12 }),
					padding({ top: 6, bottom: 4 })
				]}
			>
				<DemoStatus endsAt={endsAt} />
				<Spacer minLength={8} />
				<EndButton onEnd={onEnd} isRaised />
			</HStack>
		</Host>
	);
}

export function DemoBanner({ placement = 'card', endsAt, onEnd }: DemoBannerProps) {
	return placement === 'accessory' ? (
		<DemoAccessory endsAt={endsAt} onEnd={onEnd} />
	) : (
		<DemoCard endsAt={endsAt} onEnd={onEnd} />
	);
}
