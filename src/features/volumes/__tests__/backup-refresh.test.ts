import { describe, expect, it } from 'vite-plus/test';

import type { BackupEntry } from '@/sdk/models/volume/Backup';

import { backupRefreshCount, mergeRefreshedBackups } from '../backup-refresh';

function entry(id: string, status?: string): BackupEntry {
	return { id, volumeName: 'v', size: 0, createdAt: '', status };
}

function entries(count: number, prefix = 'b') {
	return Array.from({ length: count }, (_, index) => entry(`${prefix}${index}`));
}

describe('backupRefreshCount', () => {
	it('returns zero when nothing is running', () => {
		expect(backupRefreshCount(entries(3))).toBe(0);
	});

	it('covers every page up to the last running backup', () => {
		const list = entries(120);
		list[2] = entry('r1', 'running');
		expect(backupRefreshCount(list)).toBe(50);
		list[75] = entry('r2', 'running');
		expect(backupRefreshCount(list)).toBe(100);
	});
});

describe('mergeRefreshedBackups', () => {
	it('keeps loaded pages beyond the refreshed window', () => {
		const existing = entries(100);
		const fetched = [entry('new'), ...existing.slice(0, 49)];
		const merged = mergeRefreshedBackups(existing, fetched, 50);
		expect(merged).toHaveLength(101);
		expect(merged[0]?.id).toBe('new');
		expect(merged.at(-1)?.id).toBe('b99');
		expect(new Set(merged.map((b) => b.id)).size).toBe(merged.length);
	});

	it('drops entries shifted into the refreshed window', () => {
		const existing = entries(100);
		const fetched = existing.slice(1, 51);
		const merged = mergeRefreshedBackups(existing, fetched, 50);
		expect(merged.map((b) => b.id)).toEqual(existing.slice(1).map((b) => b.id));
	});

	it('returns the fetched list when it reached the end', () => {
		const existing = entries(30);
		const fetched = existing.slice(0, 29);
		expect(mergeRefreshedBackups(existing, fetched, 50)).toEqual(fetched);
	});
});
