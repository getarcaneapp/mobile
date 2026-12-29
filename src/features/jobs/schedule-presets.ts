import { CronExpression } from './cron-expression';

export type CronFormat = 'fiveFields' | 'sixFields';

export type ClockSchedule =
	| { kind: 'daily'; hour: number; minute: number }
	| { kind: 'weekly'; weekday: number; hour: number; minute: number };

export type PresetSchedule = { kind: 'interval'; id: IntervalID } | ClockSchedule;

export type Schedule = PresetSchedule | { kind: 'custom' };

export type ScheduleChoice = { value: string; label: string };

const intervals = {
	'minutes-2': '*/2 * * * *',
	'minutes-5': '*/5 * * * *',
	'minutes-10': '*/10 * * * *',
	'minutes-15': '*/15 * * * *',
	'minutes-30': '*/30 * * * *',
	'hours-1': '0 * * * *',
	'hours-2': '0 */2 * * *',
	'hours-4': '0 */4 * * *',
	'hours-6': '0 */6 * * *',
	'hours-12': '0 */12 * * *'
} as const;

type IntervalID = keyof typeof intervals;

const intervalIDs = Object.keys(intervals) as IntervalID[];

const isIntervalID = (choice: string): choice is IntervalID => choice in intervals;

export const customChoice = 'custom';

export const scheduleChoices: ScheduleChoice[] = [
	...Object.entries(intervals).map(([value, cron]) => ({
		value,
		label: CronExpression.readable(cron) ?? cron
	})),
	{ value: 'daily', label: 'Daily' },
	{ value: 'weekly', label: 'Weekly' },
	{ value: customChoice, label: 'Custom' }
];

const custom: Schedule = { kind: 'custom' };

const clockPattern = /^(\d{1,2}) (\d{1,2}) \* \* (\*|[0-6])$/;

function clockSchedule(fiveFields: string): Schedule {
	const match = clockPattern.exec(fiveFields);
	if (!match) return custom;
	const [, minute, hour, weekday] = match;
	const time = { hour: Number(hour), minute: Number(minute) };
	if (time.hour > 23 || time.minute > 59) return custom;
	return weekday === '*'
		? { kind: 'daily', ...time }
		: { kind: 'weekly', weekday: Number(weekday), ...time };
}

export function parseSchedule(expression: string, format: CronFormat): Schedule {
	if (format === 'sixFields' && !expression.startsWith('0 ')) return custom;
	const fiveFields = format === 'sixFields' ? expression.slice(2) : expression;
	const interval = intervalIDs.find((id) => intervals[id] === fiveFields);
	if (interval !== undefined) return { kind: 'interval', id: interval };
	const schedule = clockSchedule(fiveFields);
	return schedule.kind !== 'custom' && scheduleExpression(schedule, format) === expression
		? schedule
		: custom;
}

export function scheduleExpression(schedule: PresetSchedule, format: CronFormat): string {
	const fiveFields = fiveFieldExpression(schedule);
	return format === 'sixFields' ? `0 ${fiveFields}` : fiveFields;
}

function fiveFieldExpression(schedule: PresetSchedule): string {
	switch (schedule.kind) {
		case 'interval':
			return intervals[schedule.id];
		case 'daily':
			return `${schedule.minute} ${schedule.hour} * * *`;
		case 'weekly':
			return `${schedule.minute} ${schedule.hour} * * ${schedule.weekday}`;
	}
}

export function choiceOf(schedule: Schedule): string {
	return schedule.kind === 'interval' ? schedule.id : schedule.kind;
}

export function scheduleForChoice(choice: string, current: Schedule): Schedule {
	const { hour, minute } =
		current.kind === 'daily' || current.kind === 'weekly' ? current : { hour: 0, minute: 0 };
	if (choice === 'daily') return { kind: 'daily', hour, minute };
	if (choice === 'weekly') return { kind: 'weekly', weekday: 0, hour, minute };
	return isIntervalID(choice) ? { kind: 'interval', id: choice } : custom;
}

const clockDescriptor = /^@(daily|midnight|weekly|monthly|yearly|annually)$/;

export function runsAtClockTime(expression: string): boolean {
	const fields = expression.trim().split(/\s+/);
	if (fields.length === 1) return clockDescriptor.test(fields[0] ?? '');
	if (fields.length !== 5 && fields.length !== 6) return false;
	if (fields[0]?.includes('=')) return false;
	return /^\d/.test(fields[fields.length - 4] ?? '');
}

export const isCronExpression = (schedule: string) => /^[@*\d]/.test(schedule);
