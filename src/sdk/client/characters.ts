export const DIGITS = '0123456789';
export const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

export function containsOnly(value: string, allowed: string): boolean {
	for (const character of value) if (!allowed.includes(character)) return false;
	return true;
}

export function isDigits(value: string): boolean {
	return value !== '' && containsOnly(value, DIGITS);
}
