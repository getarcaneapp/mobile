import { describe, expect, it } from 'vite-plus/test';

import { CronExpression } from '../cron-expression';
import {
	choiceOf,
	customChoice,
	isCronExpression,
	parseSchedule,
	runsAtClockTime,
	scheduleChoices,
	scheduleExpression,
	scheduleForChoice,
	type CronFormat,
	type Schedule
} from '../schedule-presets';

const midnight: Schedule = { kind: 'daily', hour: 0, minute: 0 };

function written(choice: string, format: CronFormat, current: Schedule = { kind: 'custom' }) {
	const schedule = scheduleForChoice(choice, current);
	return schedule.kind === 'custom' ? undefined : scheduleExpression(schedule, format);
}

const presets: [choice: string, label: string, fiveFields: string][] = [
	['minutes-2', 'Every 2 minutes', '*/2 * * * *'],
	['minutes-5', 'Every 5 minutes', '*/5 * * * *'],
	['minutes-10', 'Every 10 minutes', '*/10 * * * *'],
	['minutes-15', 'Every 15 minutes', '*/15 * * * *'],
	['minutes-30', 'Every 30 minutes', '*/30 * * * *'],
	['hours-1', 'Every hour', '0 * * * *'],
	['hours-2', 'Every 2 hours', '0 */2 * * *'],
	['hours-4', 'Every 4 hours', '0 */4 * * *'],
	['hours-6', 'Every 6 hours', '0 */6 * * *'],
	['hours-12', 'Every 12 hours', '0 */12 * * *'],
	['daily', 'Daily', '0 0 * * *'],
	['weekly', 'Weekly', '0 0 * * 0']
];

describe('schedule presets', () => {
	it('lists every preset once, then Custom', () => {
		expect(scheduleChoices).toEqual([
			...presets.map(([value, label]) => ({ value, label })),
			{ value: customChoice, label: 'Custom' }
		]);
	});

	it.each(presets)('%s writes and reads five and six fields', (choice, _label, fiveFields) => {
		expect(written(choice, 'fiveFields')).toBe(fiveFields);
		expect(written(choice, 'sixFields')).toBe(`0 ${fiveFields}`);
		expect(choiceOf(parseSchedule(fiveFields, 'fiveFields'))).toBe(choice);
		expect(choiceOf(parseSchedule(`0 ${fiveFields}`, 'sixFields'))).toBe(choice);
	});

	it('round-trips every day and time', () => {
		for (const format of ['fiveFields', 'sixFields'] as const)
			for (const hour of [0, 2, 13, 23])
				for (const minute of [0, 5, 59]) {
					const daily = { kind: 'daily', hour, minute } as const;
					expect(parseSchedule(scheduleExpression(daily, format), format)).toEqual(daily);
					for (const weekday of [0, 1, 2, 3, 4, 5, 6]) {
						const weekly = { kind: 'weekly', weekday, hour, minute } as const;
						expect(parseSchedule(scheduleExpression(weekly, format), format)).toEqual(weekly);
					}
				}
	});

	it('keeps the time when switching between daily and weekly', () => {
		const daily: Schedule = { kind: 'daily', hour: 3, minute: 30 };
		expect(written('weekly', 'fiveFields', daily)).toBe('30 3 * * 0');
		expect(written('daily', 'sixFields', { ...daily, kind: 'weekly', weekday: 4 })).toBe(
			'0 30 3 * * *'
		);
	});

	it('writes nothing for Custom', () => {
		expect(scheduleForChoice(customChoice, midnight)).toEqual({ kind: 'custom' });
	});

	it.each([
		'',
		'* * * * *',
		'*/1 * * * *',
		'*/7 * * * *',
		'*/3 * * * *',
		'*/15 1 * * *',
		'5 * * * *',
		'5 */6 * * *',
		'0 */5 * * *',
		'0 00 * * *',
		'0 02 * * *',
		'0  2 * * *',
		' 0 2 * * *',
		'0 2 * * * ',
		'60 2 * * *',
		'0 24 * * *',
		'0 -1 * * *',
		'0 1.5 * * *',
		'0 2,14 * * *',
		'0 2 1 * *',
		'0 2 * 1 *',
		'0 2 * * 7',
		'0 2 * * 1-5',
		'0 2 * * MON',
		'0 2 * * ?',
		'0 0 2 * * *',
		'@daily',
		'@hourly',
		'@every 15m',
		'CRON_TZ=UTC 0 2 * * *'
	])('keeps %j as Custom on servers with five fields', (expression) => {
		expect(parseSchedule(expression, 'fiveFields')).toEqual({ kind: 'custom' });
	});

	it.each([
		'0 2 * * *',
		'0 0 * * *',
		'*/15 * * * *',
		'*/30 * * * * *',
		'30 0 2 * * *',
		'00 0 2 * * *',
		'* 0 2 * * *',
		'0 0 2 * * 1-5',
		'0  0 2 * * *',
		'@daily'
	])('keeps %j as Custom on servers with six fields', (expression) => {
		expect(parseSchedule(expression, 'sixFields')).toEqual({ kind: 'custom' });
	});

	it('knows which schedules run at a clock time', () => {
		for (const expression of ['0 2 * * *', '0 0 2 * * 1', '15 8,20 * * 1-5', '@daily', '@monthly'])
			expect(runsAtClockTime(expression)).toBe(true);
		for (const expression of [
			'',
			'*/15 * * * *',
			'0 */6 * * *',
			'0 0 * * * *',
			'@hourly',
			'@every 2h',
			'continuous',
			'CRON_TZ=UTC 0 2 * * *'
		])
			expect(runsAtClockTime(expression)).toBe(false);
	});

	it('tells cron from the text servers send for unscheduled jobs', () => {
		for (const schedule of ['0 2 * * *', '*/5 * * * *', '@daily'])
			expect(isCronExpression(schedule)).toBe(true);
		for (const schedule of ['', 'continuous', 'automatic (checked hourly; sent once per 24h)'])
			expect(isCronExpression(schedule)).toBe(false);
	});
});

describe('schedule descriptions', () => {
	it('describes daily and weekly times', () => {
		expect(CronExpression.readable('30 2 * * *')).toBe('Daily at 02:30');
		expect(CronExpression.readable('0 5 14 * * *')).toBe('Daily at 14:05');
		expect(CronExpression.readable('0 2 * * 0')).toBe('Every Sunday at 02:00');
		expect(CronExpression.readable('0 15 23 * * 6')).toBe('Every Saturday at 23:15');
	});

	it('leaves other schedules undescribed', () => {
		for (const expression of ['0 24 * * *', '60 2 * * *', '0 2 * * 7', '0 2 * * 1-5', '0 2 1 * *'])
			expect(CronExpression.readable(expression)).toBeUndefined();
	});
});
