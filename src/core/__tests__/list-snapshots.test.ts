import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { ListSnapshots, listSnapshotMaxAgeMs } from '@/core/networking/list-snapshots';
import { ResponseCache } from '@/core/networking/response-cache';

describe('ListSnapshots', () => {
	beforeEach(() => ListSnapshots.clear());

	it('returns a snapshot only while it is fresh', () => {
		const token = ListSnapshots.token('containers');
		expect(ListSnapshots.store('a', 'containers', [1], token, 1000)).toBeTypeOf('number');
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs - 1)).toEqual([1]);
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs)).toBeUndefined();
		expect(ListSnapshots.fresh('a', 1001)).toBeUndefined();
	});

	it('drops snapshots of a changed resource and rejects loads that started before', () => {
		const containers = ListSnapshots.token('containers');
		const images = ListSnapshots.token('images');
		ListSnapshots.store('c', 'containers', 'old', containers, 1000);
		ListSnapshots.store('i', 'images', 'kept', images, 1000);
		ListSnapshots.clearResource('containers');
		expect(ListSnapshots.fresh('c', 1001)).toBeUndefined();
		expect(ListSnapshots.fresh('i', 1001)).toBe('kept');
		expect(ListSnapshots.store('c', 'containers', 'stale', containers, 1002)).toBeUndefined();
		expect(ListSnapshots.fresh('c', 1003)).toBeUndefined();
	});

	it('clears everything when the response cache is invalidated', () => {
		const token = ListSnapshots.token('images');
		ListSnapshots.store('i', 'images', 'value', token, 1000);
		ResponseCache.invalidateAll();
		expect(ListSnapshots.fresh('i', 1001)).toBeUndefined();
		expect(ListSnapshots.store('i', 'images', 'stale', token, 1002)).toBeUndefined();
	});

	it('replaces a fresh snapshot without extending its lifetime', () => {
		const stamp = ListSnapshots.store(
			'a',
			'volumes',
			'first',
			ListSnapshots.token('volumes'),
			1000
		);
		expect(stamp).toBeDefined();
		expect(ListSnapshots.replace('a', 'second', stamp ?? 0, 5000)).toBe(true);
		expect(ListSnapshots.fresh('a', 5001)).toBe('second');
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs)).toBeUndefined();
		expect(ListSnapshots.replace('missing', 'value', 1, 5000)).toBe(false);
		expect(ListSnapshots.fresh('missing', 5001)).toBeUndefined();
	});

	it('refuses to replace a snapshot someone else stored since', () => {
		const token = ListSnapshots.token('networks');
		const older = ListSnapshots.store('n', 'networks', 'older', token, 1000) ?? 0;
		const newer = ListSnapshots.store('n', 'networks', 'newer', token, 2000) ?? 0;
		expect(ListSnapshots.replace('n', 'stale', older, 3000)).toBe(false);
		expect(ListSnapshots.fresh('n', 3001)).toBe('newer');
		expect(ListSnapshots.replace('n', 'edited', newer, 3000)).toBe(true);
		expect(ListSnapshots.fresh('n', 3001)).toBe('edited');
	});

	it('counts holders per key', () => {
		const first = ListSnapshots.hold('k');
		const second = ListSnapshots.hold('k');
		expect(ListSnapshots.isHeld('k')).toBe(true);
		first();
		first();
		expect(ListSnapshots.isHeld('k')).toBe(true);
		second();
		expect(ListSnapshots.isHeld('k')).toBe(false);
	});
});
