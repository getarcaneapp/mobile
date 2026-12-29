import { parseWholeNumber } from '@/core/text';

function stepValue(field: string): number | undefined {
	if (!field.startsWith('*/')) return undefined;
	return parseWholeNumber(field.slice(2));
}

export const weekdayNames = [
	'Sunday',
	'Monday',
	'Tuesday',
	'Wednesday',
	'Thursday',
	'Friday',
	'Saturday'
] as const;

function clockTime(minute: string, hour: string): string | undefined {
	const m = parseWholeNumber(minute);
	const h = parseWholeNumber(hour);
	if (m === undefined || h === undefined || m < 0 || m > 59 || h < 0 || h > 23) return undefined;
	return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export const CronExpression = {
	readable(expression: string): string | undefined {
		const parts = expression.split(' ').filter((part) => part !== '');
		if (parts.length === 0) return undefined;
		if (parts.length === 6) {
			const second = parts.shift() ?? '';
			const rest = parts.every((part) => part === '*');
			if (rest && second === '*') return 'Every second';
			const secondStep = stepValue(second);
			if (rest && secondStep !== undefined)
				return secondStep === 1 ? 'Every second' : `Every ${secondStep} seconds`;
			if (second !== '0') return undefined;
		}
		if (parts.length !== 5) return undefined;

		const [minute = '', hour = '', day = '', month = '', weekday = ''] = parts;
		if (parts.every((part) => part === '*')) return 'Every minute';
		if (minute === '0' && hour === '*' && day === '*' && month === '*' && weekday === '*')
			return 'Every hour';

		const minuteStep = stepValue(minute);
		if (
			minuteStep !== undefined &&
			hour === '*' &&
			day === '*' &&
			month === '*' &&
			weekday === '*'
		) {
			return minuteStep === 1 ? 'Every minute' : `Every ${minuteStep} minutes`;
		}
		const hourStep = stepValue(hour);
		if (
			minute === '0' &&
			hourStep !== undefined &&
			day === '*' &&
			month === '*' &&
			weekday === '*'
		) {
			return hourStep === 1 ? 'Every hour' : `Every ${hourStep} hours`;
		}
		const dayStep = stepValue(day);
		if (
			minute === '0' &&
			hour === '0' &&
			dayStep !== undefined &&
			month === '*' &&
			weekday === '*'
		) {
			return dayStep === 1 ? 'Daily at midnight' : `Every ${dayStep} days at midnight`;
		}
		const time = clockTime(minute, hour);
		if (time === undefined || day !== '*' || month !== '*') return undefined;
		if (weekday === '*') return `Daily at ${time}`;
		const weekdayName = weekdayNames[parseWholeNumber(weekday) ?? -1];
		return weekdayName === undefined ? undefined : `Every ${weekdayName} at ${time}`;
	}
} as const;
