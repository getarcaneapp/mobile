export type ISODateString = string;

const ZERO = 48;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const GREGORIAN_CYCLE_YEARS = 400;
const GREGORIAN_CYCLE_MS = 146_097 * DAY_MS;

function numberAt(text: string, start: number, length: number): number {
	let value = 0;
	for (let index = start; index < start + length; index++) {
		const digit = text.charCodeAt(index) - ZERO;
		if (!(digit >= 0 && digit <= 9)) return Number.NaN;
		value = value * 10 + digit;
	}
	return value;
}

function dateMs(text: string): number {
	const month = numberAt(text, 5, 2);
	const day = numberAt(text, 8, 2);
	if (text[4] !== '-' || text[7] !== '-') return Number.NaN;
	if (month < 1 || month > 12 || day < 1 || day > 31) return Number.NaN;
	const year = numberAt(text, 0, 4) + GREGORIAN_CYCLE_YEARS;
	return Date.UTC(year, month - 1, day) - GREGORIAN_CYCLE_MS;
}

function timeMs(text: string, fraction: number): number {
	const hour = numberAt(text, 11, 2);
	const minute = numberAt(text, 14, 2);
	const second = numberAt(text, 17, 2);
	if (text[13] !== ':' || text[16] !== ':' || minute > 59 || second > 59) return Number.NaN;
	const time = (hour * 60 + minute) * MINUTE_MS + second * 1000 + fraction;
	return time > DAY_MS ? Number.NaN : time;
}

function zoneLength(text: string): number {
	if (text.endsWith('Z') || text.endsWith('z')) return 1;
	return text[text.length - 3] === ':' ? 6 : 5;
}

function zoneOffsetMs(text: string, start: number): number {
	if (start === text.length - 1) return 0;
	const sign = text[start];
	const hour = numberAt(text, start + 1, 2);
	const minute = numberAt(text, text.length - 2, 2);
	if ((sign !== '+' && sign !== '-') || hour > 23 || minute > 59) return Number.NaN;
	return (hour * 60 + minute) * MINUTE_MS * (sign === '-' ? -1 : 1);
}

function fractionMs(text: string, end: number): number {
	if (end === 19) return 0;
	const length = end - 20;
	if (text[19] !== '.' || length < 1 || Number.isNaN(numberAt(text, 20, length))) return Number.NaN;
	const digits = Math.min(length, 3);
	return numberAt(text, 20, digits) * 10 ** (3 - digits);
}

export function parseArcaneDate(value: string | undefined | null): Date | undefined {
	if (value === undefined || value === null) return undefined;
	const text = value.trim();
	if (text[10] !== 'T' && text[10] !== 't') return undefined;
	const zoneStart = text.length - zoneLength(text);
	const time =
		dateMs(text) + timeMs(text, fractionMs(text, zoneStart)) - zoneOffsetMs(text, zoneStart);
	return Number.isNaN(time) ? undefined : new Date(time);
}

const timestampCacheLimit = 4096;
const timestampCache = new Map<string, number>();

export function arcaneTimestampMs(value: string | undefined | null): number | undefined {
	if (value === undefined || value === null) return undefined;
	const cached = timestampCache.get(value);
	if (cached !== undefined) return Number.isNaN(cached) ? undefined : cached;
	const parsed = parseArcaneDate(value)?.getTime() ?? Number.NaN;
	if (timestampCache.size >= timestampCacheLimit) timestampCache.clear();
	timestampCache.set(value, parsed);
	return Number.isNaN(parsed) ? undefined : parsed;
}

export function requireArcaneDate(value: string): Date {
	const date = parseArcaneDate(value);
	if (!date) throw new Error(`Invalid ISO8601 date: ${value}`);
	return date;
}

export function formatArcaneDate(date: Date): ISODateString {
	return `${date.toISOString().slice(0, -'.000Z'.length)}Z`;
}

export function timeIntervalSinceNow(value: ISODateString, now: number = Date.now()): number {
	const date = parseArcaneDate(value);
	return date ? (date.getTime() - now) / 1000 : Number.NEGATIVE_INFINITY;
}
