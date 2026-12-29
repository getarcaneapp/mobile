import { Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import type { ChangePresentation } from './security-overview-logic';

export function ChangeLabel({ change }: { change: ChangePresentation }) {
	return (
		<View
			accessible
			accessibilityLabel={change.spoken}
			style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
		>
			<Icon name={change.systemImage} size={16} color={change.color} />
			<Text
				style={[m3Type.bodySmall, { color: colors.secondaryLabel, fontVariant: ['tabular-nums'] }]}
			>
				{change.amount}
			</Text>
		</View>
	);
}
