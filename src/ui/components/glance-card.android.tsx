import { Pressable, Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { Icon } from '@/ui/Icon';

import {
	valueSuffix,
	type BigValueProps,
	type GlanceCardHeaderProps,
	type GlanceCardProps
} from './glance-card.types';
import { m3Type } from './type-scale';

const cardRadius = 28;
const valueSize = { tile: 28, card: 36, page: 45 } as const;

export function GlanceCard({ children, onPress, label }: GlanceCardProps) {
	return (
		<View
			style={{
				flex: 1,
				borderRadius: cardRadius,
				overflow: 'hidden',
				backgroundColor: colors.secondarySystemGroupedBackground
			}}
		>
			<Pressable
				onPress={onPress}
				disabled={!onPress}
				accessible={onPress !== undefined}
				accessibilityRole={onPress ? 'button' : undefined}
				accessibilityLabel={label}
				android_ripple={{ color: colors.separator as string }}
				style={{ padding: 20, gap: 14 }}
			>
				{children}
			</Pressable>
		</View>
	);
}

export function GlanceCardHeader({ title, systemImage, tint, accessory }: GlanceCardHeaderProps) {
	return (
		<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
			<Icon name={systemImage} size={20} color={tint} />
			<Text numberOfLines={1} style={[m3Type.titleSmall, { flex: 1, color: colors.label }]}>
				{title}
			</Text>
			{accessory}
		</View>
	);
}

export function BigValue(props: BigValueProps) {
	const { value, size = 'card' } = props;
	const suffix = valueSuffix(props);
	const fontSize = valueSize[size];
	return (
		<View
			accessible
			accessibilityLabel={`${value.amount} ${suffix}`.trim()}
			style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}
		>
			<Text
				numberOfLines={1}
				adjustsFontSizeToFit
				style={{ fontSize, lineHeight: fontSize * 1.25, color: colors.label, flexShrink: 1 }}
			>
				{value.amount}
			</Text>
			{suffix ? (
				<Text numberOfLines={1} style={[m3Type.titleSmall, { color: colors.secondaryLabel }]}>
					{suffix}
				</Text>
			) : null}
		</View>
	);
}
