import { describe, expect, it } from 'vite-plus/test';

import { formErrorOr, nextFormError, noFormError } from '../form-error-state';

describe('nextFormError', () => {
	it('starts a new attempt when the same message fails twice', () => {
		const first = nextFormError(noFormError, 'Name is required.');
		const second = nextFormError(first, 'Name is required.');
		expect(second.message).toBe(first.message);
		expect(second.attempt).not.toBe(first.attempt);
	});

	it('starts a new attempt when a submit clears the message and fails again', () => {
		const first = nextFormError(noFormError, 'Conflict');
		const second = nextFormError(nextFormError(first, undefined), 'Conflict');
		expect(second.attempt).not.toBe(first.attempt);
	});

	it('hides the message when cleared or empty', () => {
		const failed = nextFormError(noFormError, 'Conflict');
		expect(nextFormError(failed, undefined).message).toBeUndefined();
		expect(nextFormError(failed, '').message).toBeUndefined();
	});

	it('keeps the same state when there is nothing to clear', () => {
		expect(nextFormError(noFormError, undefined)).toBe(noFormError);
	});
});

describe('formErrorOr', () => {
	it('prefers the submit error over the load error', () => {
		const failed = nextFormError(noFormError, 'Save failed');
		expect(formErrorOr(failed, 'Load failed')).toBe(failed);
		expect(formErrorOr(noFormError, 'Load failed').message).toBe('Load failed');
		expect(formErrorOr(noFormError, undefined)).toBe(noFormError);
	});
});
