import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

import type { Environment } from '@/sdk/models/environment/EnvironmentModel';

import { makeBucket, reloadingBuckets, withEnvironmentUpdates } from '../updates-logic';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

function env(id: string): Environment {
	return { id, name: id } as Environment;
}

describe('reloadingBuckets', () => {
	it('keeps loaded content while marking buckets as loading', () => {
		const previous = { ...makeBucket(env('1')), totalImages: 4, byRef: { a: {} as never } };
		const [bucket] = reloadingBuckets([env('1')], [previous]);
		assert.equal(bucket?.loading, true);
		assert.equal(bucket?.totalImages, 4);
		assert.equal(bucket?.byRef, previous.byRef);
	});

	it('starts new environments empty and drops removed ones', () => {
		const result = reloadingBuckets([env('2')], [makeBucket(env('1'))]);
		assert.deepEqual(
			result.map((b) => [b.id, b.loading, b.images.length]),
			[['2', true, 0]]
		);
	});
});

describe('withEnvironmentUpdates', () => {
	const updates = { images: [], byRef: {}, totalImages: 7 };

	it('updates the matching environment after the list was reordered', () => {
		const result = withEnvironmentUpdates(
			[makeBucket(env('2'), true), makeBucket(env('1'), true)],
			'1',
			updates
		);
		assert.deepEqual(
			result.map((b) => [b.id, b.totalImages, b.loading]),
			[
				['2', 0, true],
				['1', 7, false]
			]
		);
	});

	it('ignores results for an environment that is gone', () => {
		const buckets = [makeBucket(env('2'))];
		assert.deepEqual(withEnvironmentUpdates(buckets, '1', updates), buckets);
	});
});
