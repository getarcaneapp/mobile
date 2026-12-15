import { describe, expect, it } from 'vite-plus/test';

import {
	accountFieldsPatch,
	accountHiddenFields,
	decodeHiddenFields,
	toggleHiddenField
} from '../agent-card-fields';

describe('agent card fields', () => {
	it('reads hidden columns from the shared dashboard table preference', () => {
		expect(
			accountHiddenFields({
				tablePreferences: { dashboardEnvironments: { hiddenColumns: ['cpu', 'disk'] } }
			})
		).toEqual(['cpu', 'disk']);
		expect(accountHiddenFields(undefined)).toEqual([]);
	});

	it('decodes locally stored fields and ignores malformed values', () => {
		expect(decodeHiddenFields('["memory",3]')).toEqual(['memory']);
		expect(decodeHiddenFields('{')).toEqual([]);
		expect(decodeHiddenFields('')).toEqual([]);
	});

	it('toggles a field', () => {
		expect(toggleHiddenField(['cpu'], 'cpu')).toEqual([]);
		expect(toggleHiddenField(['cpu'], 'disk')).toEqual(['cpu', 'disk']);
	});

	it('keeps other dashboard table settings when saving', () => {
		expect(
			accountFieldsPatch(
				{ tablePreferences: { dashboardEnvironments: { hiddenColumns: ['cpu'], limit: 20 } } },
				['disk']
			)
		).toEqual({
			tablePreferences: { dashboardEnvironments: { hiddenColumns: ['disk'], limit: 20 } }
		});
	});
});
