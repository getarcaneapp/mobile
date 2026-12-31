export function normalizedTOTPCode(text: string): string | undefined {
	const digits = text.replace(/\s/g, '');
	return /^\d{6}$/.test(digits) ? digits : undefined;
}

export function authenticatorAppURL(username: string, secret: string): string {
	return `otpauth://totp/Arcane:${encodeURIComponent(username)}?secret=${encodeURIComponent(secret)}&issuer=Arcane`;
}
