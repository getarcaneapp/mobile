import { expect, it, vi } from 'vite-plus/test';

import { sleep } from '@/core/sleep';

it('removes completed waits and cancels the pending timer on abort', async () => {
	vi.useFakeTimers();
	try {
		const controller = new AbortController();
		const { signal } = controller;
		const add = vi.spyOn(signal, 'addEventListener');
		const remove = vi.spyOn(signal, 'removeEventListener');
		const first = sleep(3000, signal);
		vi.advanceTimersByTime(3000);
		await first;
		expect(remove).toHaveBeenCalledWith('abort', add.mock.calls[0]?.[1]);
		const pending = sleep(3000, signal);
		controller.abort();
		await pending;
		await sleep(3000, signal);
		expect(add).toHaveBeenCalledTimes(2);
		expect(vi.getTimerCount()).toBe(0);
	} finally {
		vi.useRealTimers();
	}
});
