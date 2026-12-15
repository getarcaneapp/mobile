import { describe, expect, it } from 'vite-plus/test';

import {
	normalizedEnvironmentFilter,
	parsedEnvironmentFilters,
	shownEnvironments,
	toggledEnvironmentFilter
} from '@/stores/environment-filter';

const enabled = [{ id: '0' }, { id: '1' }, { id: '2' }];

describe('environment filter', () => {
	it('shows every agent without a filter or when no pick still exists', () => {
		expect(shownEnvironments(enabled, [])).toEqual(enabled);
		expect(shownEnvironments(enabled, ['gone'])).toEqual(enabled);
		expect(shownEnvironments(enabled, ['2', 'gone'])).toEqual([{ id: '2' }]);
	});

	it('stores no filter when every agent is picked and drops unknown agents', () => {
		expect(normalizedEnvironmentFilter(['0', '1', '2'], ['2', '0', '1'])).toEqual([]);
		expect(normalizedEnvironmentFilter(['0', '1', '2'], ['gone', '1', '0'])).toEqual(['0', '1']);
	});

	it('toggles agents in and out of the selection', () => {
		expect(toggledEnvironmentFilter([], '1')).toEqual(['1']);
		expect(toggledEnvironmentFilter(['1', '2'], '1')).toEqual(['2']);
	});

	it('reads only valid stored filters', () => {
		expect(parsedEnvironmentFilters({ a: ['1'], b: [], c: [1], d: 'x' })).toEqual({ a: ['1'] });
		expect(parsedEnvironmentFilters(['1'])).toEqual({});
	});
});
