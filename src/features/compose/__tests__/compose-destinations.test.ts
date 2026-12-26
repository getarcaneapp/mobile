import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { occurrenceKeys } from '../compose-actions';
import {
	decodeComposeDestination,
	encodeComposeDestination,
	nativeFieldsDestination
} from '../compose-destinations';

describe('decodeComposeDestination', () => {
	it('round-trips a destination', () => {
		const destination = nativeFieldsDestination({ session: 's' }, ['services'], 'Services', false);
		assert.deepEqual(decodeComposeDestination(encodeComposeDestination(destination)), destination);
	});

	it('rejects malformed links', () => {
		for (const payload of [
			'',
			'null',
			'1',
			'{}',
			'{"screen":"editor"}',
			'{"screen":"editor","binding":{}}'
		])
			assert.equal(decodeComposeDestination(`compose:${payload}`), undefined);
	});
});

describe('occurrenceKeys', () => {
	it('keeps keys unique for duplicates and stable when another row is removed', () => {
		assert.deepEqual(occurrenceKeys(['a', 'b', 'a']), ['0:a', '0:b', '1:a']);
		assert.deepEqual(occurrenceKeys(['b']), ['0:b']);
	});
});
