import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';

const app = vi.hoisted(() => ({ change: (_state: string) => {} }));

vi.mock('react-native', () => ({
	AppState: {
		addEventListener: (_event: string, listener: (state: string) => void) => {
			app.change = listener;
			return { remove: () => {} };
		}
	}
}));

import { DemoService } from '@/core/auth/demo-service';

const request = vi.fn<() => Promise<Response>>();
const settle = () => vi.advanceTimersByTimeAsync(0);

function returnToApp() {
	app.change('background');
	app.change('active');
}

beforeEach(() => {
	vi.useFakeTimers();
	request.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
	vi.stubGlobal('fetch', request);
});

afterEach(() => {
	DemoService.stopHeartbeat();
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it('reports a demo the server dropped when the app returns', async () => {
	const lost = vi.fn();
	DemoService.startHeartbeat(lost);
	returnToApp();
	await settle();
	expect(lost).not.toHaveBeenCalled();

	request.mockResolvedValue(new Response(null, { status: 404 }));
	returnToApp();
	await settle();
	expect(lost).toHaveBeenCalledOnce();
});

it('keeps the demo when the server cannot be reached', async () => {
	const lost = vi.fn();
	DemoService.startHeartbeat(lost);
	request.mockRejectedValue(new Error('offline'));
	returnToApp();
	await settle();
	expect(lost).not.toHaveBeenCalled();
});

it('ignores a late answer for a demo that already ended', async () => {
	const lost = vi.fn();
	DemoService.startHeartbeat(lost);
	request.mockResolvedValue(new Response(null, { status: 404 }));
	returnToApp();
	DemoService.stopHeartbeat();
	await settle();
	expect(lost).not.toHaveBeenCalled();
});
