import { expect, it, vi } from 'vite-plus/test';
import { containerActionKey, trackContainerAction } from '../container-progress';

it('blocks overlapping actions only for the same session, agent and container', async () => {
	const key = containerActionKey('a', '1', 'db');
	const run = vi.fn(async () => {});
	const first = trackContainerAction(key, 'restart', run);
	const duplicate = trackContainerAction(key, 'stop', run);
	const other = trackContainerAction(containerActionKey('a', '2', 'db'), 'start', run);
	expect(await Promise.all([first, duplicate, other])).toEqual([true, false, true]);
	expect(run).toHaveBeenCalledTimes(2);
	await expect(
		trackContainerAction(key, 'stop', async () => {
			throw new Error('offline');
		})
	).rejects.toThrow('offline');
	expect(await trackContainerAction(key, 'stop', run)).toBe(true);
});
