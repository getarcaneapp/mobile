import { Text, View } from 'react-native';

import { colors } from '@/theme/colors';
import { m3Type, monoFamily } from '@/ui/components/type-scale';

import { ValueRow } from './android-material';
import type { DetailRow } from './detail-rows.types';

export function DetailRows({ rows }: { rows: readonly DetailRow[] }) {
	return (
		<>
			{rows.map((row) =>
				row.stacked ? (
					<View key={row.label} style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 3 }}>
						<Text style={[m3Type.labelMedium, { color: colors.secondaryLabel }]}>{row.label}</Text>
						<Text
							selectable
							style={[
								m3Type.bodyLarge,
								{
									color: colors.label,
									fontFamily: row.stacked === 'code' ? monoFamily : undefined
								}
							]}
						>
							{row.value}
						</Text>
					</View>
				) : (
					<ValueRow key={row.label} title={row.label} value={row.value} />
				)
			)}
		</>
	);
}
