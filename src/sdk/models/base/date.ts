import { isDigits } from '../../client/characters';

export type ISODateString = string;

export function parseArcaneDate(value: string | undefined | null): Date | undefined {
	if (value === undefined || value === null) return undefined;
	const text = value.trim().toUpperCase();
	const zoneStart = text.endsWith('Z')
		? text.length - 1
		: Math.max(text.lastIndexOf('+'), text.lastIndexOf('-'));
	if (text[10] !== 'T' || zoneStart < 19) return undefined;
	const fraction = text.slice(19, zoneStart);
	if (fraction !== '' && (fraction[0] !== '.' || !isDigits(fraction.slice(1)))) return undefined;
	const millis = fraction === '' ? '' : fraction.slice(0, 4).padEnd(4, '0');
	const zone = text.slice(zoneStart);
	if (zone !== 'Z' && zone.length !== 5 && zone.length !== 6) return undefined;
	const offset = zone.length === 5 ? `${zone.slice(0, 3)}:${zone.slice(3)}` : zone;
	const parsed = Date.parse(`${text.slice(0, 19)}${millis}${offset}`);
	return Number.isNaN(parsed) ? undefined : new Date(parsed);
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
