import { Host } from '@/ui/host';
import { DatePickerDialog } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatDate } from '@/core/date-formatting';
import { colors } from '@/theme/colors';
import { m3 } from '@/ui/components/material-colors';
import { m3Type } from '@/ui/components/type-scale';

const localDayAsUTC = (date: Date) =>
	new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));

export function DatePickerRow({
	title,
	value,
	onChange,
	minimumDate,
	disabled = false
}: {
	title: string;
	value: Date;
	onChange: (date: Date) => void;
	minimumDate?: Date;
	disabled?: boolean;
}) {
	const [isPicking, setIsPicking] = useState(false);
	const label = formatDate(value, 'abbreviated', 'omitted');

	const pickDate = (picked: Date) => {
		const next = new Date(value);
		next.setFullYear(picked.getUTCFullYear(), picked.getUTCMonth(), picked.getUTCDate());
		onChange(next);
		setIsPicking(false);
	};

	return (
		<View>
			<Pressable
				onPress={() => setIsPicking(true)}
				disabled={disabled}
				accessibilityRole="button"
				accessibilityLabel={`${title}, ${label}`}
				android_ripple={{ color: colors.separator as string }}
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 16,
					minHeight: 56,
					paddingHorizontal: 16,
					opacity: disabled ? 0.5 : 1
				}}
			>
				<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>{title}</Text>
				<Text style={[m3Type.labelLarge, { color: m3.primary }]}>{label}</Text>
			</Pressable>
			{isPicking ? (
				<Host matchContents>
					<DatePickerDialog
						initialDate={localDayAsUTC(value).toISOString()}
						selectableDates={minimumDate ? { start: localDayAsUTC(minimumDate) } : undefined}
						onDateSelected={pickDate}
						onDismissRequest={() => setIsPicking(false)}
					/>
				</Host>
			) : null}
		</View>
	);
}
