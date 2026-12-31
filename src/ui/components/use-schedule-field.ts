import { useState } from 'react';

import { CronExpression, weekdayNames } from '@/features/jobs/cron-expression';
import { useCronFormat } from '@/features/jobs/cron-format';
import {
	choiceOf,
	customChoice,
	parseSchedule,
	runsAtClockTime,
	scheduleExpression,
	scheduleForChoice,
	type ClockSchedule,
	type Schedule
} from '@/features/jobs/schedule-presets';
import { useServerTimeZone } from '@/features/jobs/server-time-zone';

import type { ScheduleFieldProps } from './schedule-field.types';

export const weekdayOptions = weekdayNames.map((label, value) => ({ label, value }));

const clockDate = ({ hour, minute }: ClockSchedule) => new Date(2001, 0, 1, hour, minute);

export function useScheduleField({ value, onChange, environmentID }: ScheduleFieldProps) {
	const format = useCronFormat();
	const timeZone = useServerTimeZone(runsAtClockTime(value) ? environmentID : undefined);
	const [customValue, setCustomValue] = useState<string>();
	const parsed = parseSchedule(value, format);
	const isCustom = parsed.kind === 'custom' || customValue === value;
	const clock = !isCustom && parsed.kind !== 'interval' ? parsed : undefined;
	const choice = isCustom ? customChoice : choiceOf(parsed);

	const apply = (schedule: Schedule) => {
		if (schedule.kind === 'custom') return;
		const expression = scheduleExpression(schedule, format);
		setCustomValue(undefined);
		if (expression !== value) onChange(expression);
	};

	return {
		choice,
		setChoice: (next: string) => {
			if (next === choice) return;
			if (next === customChoice) setCustomValue(value);
			else apply(scheduleForChoice(next, parsed));
		},
		weekday: clock?.kind === 'weekly' ? clock.weekday : undefined,
		setWeekday: (weekday: number) => {
			if (clock?.kind === 'weekly') apply({ ...clock, weekday });
		},
		time: clock && clockDate(clock),
		setTime: (time: Date) => {
			if (clock) apply({ ...clock, hour: time.getHours(), minute: time.getMinutes() });
		},
		isCustom,
		setExpression: (expression: string) => {
			setCustomValue(expression);
			onChange(expression);
		},
		placeholder: format === 'sixFields' ? '0 * * * * *' : '* * * * *',
		readable: isCustom ? CronExpression.readable(value) : undefined,
		timeZone
	};
}
