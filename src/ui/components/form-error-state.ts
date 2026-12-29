import { useReducer } from 'react';

export type FormError = { message: string | undefined; attempt: number };

export const noFormError: FormError = { message: undefined, attempt: 0 };

export function nextFormError(previous: FormError, message: string | undefined): FormError {
	if (message) return { message, attempt: previous.attempt + 1 };
	return previous.message === undefined ? previous : { ...previous, message: undefined };
}

export function formErrorOr(error: FormError, fallback: string | undefined): FormError {
	return error.message === undefined && fallback ? { message: fallback, attempt: 0 } : error;
}

export function useFormError() {
	return useReducer(nextFormError, noFormError);
}
