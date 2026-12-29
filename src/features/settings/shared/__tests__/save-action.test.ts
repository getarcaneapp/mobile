import { describe, expect, it } from 'vite-plus/test';

import { saveActionState } from '../save-action';

const changed = { hasChanges: true, isSaving: false };

describe('saveActionState', () => {
	it('hides Save until something changes', () => {
		expect(saveActionState({ hasChanges: false, isSaving: false })).toEqual({
			isVisible: false,
			saveDisabled: true,
			discardDisabled: false
		});
	});

	it('allows saving and discarding changes', () => {
		expect(saveActionState(changed)).toEqual({
			isVisible: true,
			saveDisabled: false,
			discardDisabled: false
		});
	});

	it('blocks invalid changes from saving but not from being discarded', () => {
		expect(saveActionState({ ...changed, canSave: false })).toEqual({
			isVisible: true,
			saveDisabled: true,
			discardDisabled: false
		});
	});

	it('blocks both actions while loading or testing', () => {
		expect(saveActionState({ ...changed, isInteractionDisabled: true })).toEqual({
			isVisible: true,
			saveDisabled: true,
			discardDisabled: true
		});
	});

	it('keeps progress visible and blocks a second save while saving', () => {
		for (const hasChanges of [true, false]) {
			expect(saveActionState({ hasChanges, isSaving: true })).toEqual({
				isVisible: true,
				saveDisabled: true,
				discardDisabled: true
			});
		}
	});
});
