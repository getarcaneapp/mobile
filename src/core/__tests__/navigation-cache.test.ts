import { expect, it } from 'vite-plus/test';
import { clearNavigationCaches, navigationCache } from '../navigation-cache';
import { ResponseCache } from '../networking/response-cache';

it('bounds navigation entries and drops all resource types at session and cache resets', () => {
	const containers = navigationCache<number>();
	const volumes = navigationCache<string>();
	for (let i = 0; i < 100; i++) containers.set(String(i), i);
	expect(containers.get('0')).toBeUndefined();
	expect(containers.get('99')).toBe(99);
	volumes.set('db', 'local');
	clearNavigationCaches();
	expect(containers.get('99')).toBeUndefined();
	expect(volumes.get('db')).toBeUndefined();
	volumes.set('db', 'remote');
	ResponseCache.invalidateAll();
	expect(volumes.get('db')).toBeUndefined();
});
