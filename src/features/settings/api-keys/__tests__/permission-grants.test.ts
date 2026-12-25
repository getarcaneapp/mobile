import { describe, expect, it, vi } from 'vite-plus/test';

import { permissionGrants } from '../permission-picker-logic';

vi.mock('@/theme/colors', () => ({}));

describe('permissionGrants', () => {
	const existing = [
		{ permission: 'containers:list', environmentId: 'e1' },
		{ permission: 'containers:list', environmentId: 'e2' },
		{ permission: 'images:list' }
	];

	it('keeps the environment scope of grants that stay selected', () => {
		expect(permissionGrants(new Set(['containers:list', 'images:list']), existing)).toEqual(
			existing
		);
	});

	it('drops deselected grants and adds new ones without a scope', () => {
		expect(permissionGrants(new Set(['containers:list', 'volumes:list']), existing)).toEqual([
			{ permission: 'containers:list', environmentId: 'e1' },
			{ permission: 'containers:list', environmentId: 'e2' },
			{ permission: 'volumes:list' }
		]);
	});
});
