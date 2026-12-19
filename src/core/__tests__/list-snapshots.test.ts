import { beforeEach, describe, expect, it } from 'vite-plus/test';

import { ListSnapshots, listSnapshotMaxAgeMs } from '@/core/networking/list-snapshots';
import { ResponseCache } from '@/core/networking/response-cache';

describe('ListSnapshots', () => {
	beforeEach(() => ListSnapshots.clear());

	it('returns a snapshot only while it is fresh', () => {
		const token = ListSnapshots.begin('a', 'containers');
		expect(ListSnapshots.store(token, [1], 1000)).toBeTypeOf('number');
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs - 1)).toEqual([1]);
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs)).toBeUndefined();
		expect(ListSnapshots.fresh('a', 1001)).toBeUndefined();
	});

	it('drops snapshots of a changed resource and rejects loads that started before', () => {
		ListSnapshots.store(ListSnapshots.begin('c', 'containers'), 'old', 1000);
		ListSnapshots.store(ListSnapshots.begin('i', 'images'), 'kept', 1000);
		const containers = ListSnapshots.begin('c', 'containers');
		ListSnapshots.clearResource('containers');
		expect(ListSnapshots.fresh('c', 1001)).toBeUndefined();
		expect(ListSnapshots.fresh('i', 1001)).toBe('kept');
		expect(ListSnapshots.store(containers, 'stale', 1002)).toBeUndefined();
		expect(ListSnapshots.fresh('c', 1003)).toBeUndefined();
	});

	it('clears everything when the response cache is invalidated', () => {
		ListSnapshots.store(ListSnapshots.begin('i', 'images'), 'value', 1000);
		const token = ListSnapshots.begin('i', 'images');
		ResponseCache.invalidateAll();
		expect(ListSnapshots.fresh('i', 1001)).toBeUndefined();
		expect(ListSnapshots.store(token, 'stale', 1002)).toBeUndefined();
	});

	it('replaces a fresh snapshot without extending its lifetime', () => {
		const stamp = ListSnapshots.store(ListSnapshots.begin('a', 'volumes'), 'first', 1000);
		expect(stamp).toBeDefined();
		expect(ListSnapshots.replace('a', 'second', stamp ?? 0, 5000)).toBe(true);
		expect(ListSnapshots.fresh('a', 5001)).toBe('second');
		expect(ListSnapshots.fresh('a', 1000 + listSnapshotMaxAgeMs)).toBeUndefined();
		expect(ListSnapshots.replace('missing', 'value', 1, 5000)).toBe(false);
		expect(ListSnapshots.fresh('missing', 5001)).toBeUndefined();
	});

	it('refuses to replace a snapshot someone else stored since', () => {
		const older = ListSnapshots.store(ListSnapshots.begin('n', 'networks'), 'older', 1000) ?? 0;
		const newer = ListSnapshots.store(ListSnapshots.begin('n', 'networks'), 'newer', 2000) ?? 0;
		expect(ListSnapshots.replace('n', 'stale', older, 3000)).toBe(false);
		expect(ListSnapshots.fresh('n', 3001)).toBe('newer');
		expect(ListSnapshots.replace('n', 'edited', newer, 3000)).toBe(true);
		expect(ListSnapshots.fresh('n', 3001)).toBe('edited');
	});

	it('tracks only pending loads independently per key', () => {
		const first = ListSnapshots.begin('a', 'images');
		const other = ListSnapshots.begin('b', 'images');
		const latest = ListSnapshots.begin('a', 'images');
		expect(ListSnapshots.store(first, 'old')).toBeUndefined();
		expect(ListSnapshots.store(other, 'other')).toBeDefined();
		expect(ListSnapshots.store(latest, 'new')).toBeDefined();
		expect(ListSnapshots.finish(latest)).toBe(false);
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
