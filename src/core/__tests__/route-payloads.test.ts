import { expect, it, vi } from 'vite-plus/test';
import { clearNavigationCaches } from '../navigation-cache';
import { createRoutePayloads } from '../route-payloads';

let unmount: () => void;
vi.mock('react', () => ({
	useState: (initial: () => unknown) => [initial()],
	useEffect: (effect: () => () => void) => {
		unmount = effect();
	}
}));

it('releases only the closed screen’s payload until the session ends', () => {
	const payloads = createRoutePayloads<string>('s');
	const first = payloads.put('first');
	const second = payloads.put('second');
	expect(payloads.usePayload(first)).toBe('first');
	unmount();
	expect(payloads.get(first)).toBeUndefined();
	expect(payloads.get(second)).toBe('second');
	clearNavigationCaches();
	expect(payloads.get(second)).toBeUndefined();
});
