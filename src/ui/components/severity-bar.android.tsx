import { Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { SegmentDot, SegmentedBar } from '@/ui/charts/segmented-bar';

import { severitySegments, type SeverityBarProps } from './severity-bar.types';
import { m3Type } from './type-scale';

export function SeverityBar(props: SeverityBarProps) {
	const { segments, summary } = severitySegments(props);
	return (
		<View accessible accessibilityLabel={summary} style={{ gap: 8 }}>
			<SegmentedBar segments={segments} height={10} label={summary} />
			<View style={{ flexDirection: 'row', gap: 12 }}>
				{segments.map((segment) => (
					<View key={segment.id} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
						<Text
							style={[
								m3Type.labelMedium,
								{
									color: segment.value > 0 ? colors.label : colors.secondaryLabel,
									fontVariant: ['tabular-nums']
								}
							]}
						>
							{segment.text}
						</Text>
						<View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
							<SegmentDot segment={segment} size={7} />
							<Text
								style={[m3Type.labelSmall, { fontWeight: '400', color: colors.secondaryLabel }]}
							>
								{segment.label}
							</Text>
						</View>
					</View>
				))}
			</View>
		</View>
	);
}
