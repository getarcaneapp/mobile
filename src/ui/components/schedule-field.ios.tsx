import { DatePicker } from '@expo/ui/swift-ui';

import { scheduleChoices } from '@/features/jobs/schedule-presets';

import { FormPicker, FormTextField, FormValueRow } from './form-fields';
import type { ScheduleFieldProps } from './schedule-field.types';
import { useScheduleField, weekdayOptions } from './use-schedule-field';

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
			{field.time ? (
				<DatePicker
					title="Time"
					selection={field.time}
					displayedComponents={['hourAndMinute']}
					onDateChange={field.setTime}
				/>
			) : null}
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
