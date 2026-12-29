import { TimePickerDialog } from '@expo/ui/jetpack-compose';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { formatDate } from '@/core/date-formatting';
import { scheduleChoices } from '@/features/jobs/schedule-presets';
import { colors } from '@/theme/colors';
import { Host } from '@/ui/host';

import { FormPicker, FormTextField, FormValueRow } from './form-fields';
import type { ScheduleFieldProps } from './schedule-field.types';
import { m3Type } from './type-scale';
import { useScheduleField, weekdayOptions } from './use-schedule-field';

function TimeRow({ time, onChange }: { time: Date; onChange: (time: Date) => void }) {
	const [open, setOpen] = useState(false);
	const label = formatDate(time, 'omitted', 'shortened');
	return (
		<View>
			<Pressable
				onPress={() => setOpen(true)}
				accessibilityRole="button"
				accessibilityLabel={`Time, ${label}`}
				android_ripple={{ color: colors.separator as string }}
				style={{
					flexDirection: 'row',
					alignItems: 'center',
					gap: 16,
					minHeight: 56,
					paddingHorizontal: 16
				}}
			>
				<Text style={[m3Type.bodyLarge, { color: colors.label, flex: 1 }]}>Time</Text>
				<Text style={[m3Type.bodyLarge, { color: colors.secondaryLabel }]}>{label}</Text>
			</Pressable>
			{open ? (
				<Host matchContents>
					<TimePickerDialog
						initialDate={time.toISOString()}
						showVariantToggle
						onDateSelected={(picked) => {
							onChange(picked);
							setOpen(false);
						}}
						onDismissRequest={() => setOpen(false)}
					/>
				</Host>
			) : null}
		</View>
	);
}

export function ScheduleField(props: ScheduleFieldProps) {
	const field = useScheduleField(props);
	return (
		<>
			<FormPicker
				title={props.title ?? 'Schedule'}
				selection={field.choice}
				onSelectionChange={field.setChoice}
				options={scheduleChoices}
			/>
			{field.weekday !== undefined ? (
				<FormPicker
					title="Day"
					selection={field.weekday}
					onSelectionChange={field.setWeekday}
					options={weekdayOptions}
				/>
			) : null}
			{field.time ? <TimeRow time={field.time} onChange={field.setTime} /> : null}
			{field.isCustom ? (
				<FormTextField
					title="Cron Expression"
					placeholder={field.placeholder}
					text={props.value}
					onChangeText={field.setExpression}
					autocapitalization="never"
					autocorrectionDisabled
					monospaced
					helper={field.readable}
				/>
			) : null}
			{field.timeZone ? <FormValueRow title="Time Zone" value={field.timeZone} /> : null}
		</>
	);
}
