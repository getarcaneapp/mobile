import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

import { friendlyErrorMessage, localNetworkAccessMessage } from '@/core/errors';
import { ArcaneError } from '@/sdk/errors/ArcaneError';
import type { FetchLike } from '@/sdk/http/fetching';

const native = vi.hoisted(() => ({
	os: 'android',
	version: 37,
	check: vi.fn<(permission: string) => Promise<boolean>>(),
	request: vi.fn<(permission: string) => Promise<string>>()
}));

vi.mock('react-native', () => ({
	Platform: {
		get OS() {
			return native.os;
		},
		get Version() {
			return native.version;
		}
	},
	PermissionsAndroid: {
		check: native.check,
		request: native.request,
		RESULTS: { GRANTED: 'granted' }
	}
}));

const base = vi.fn<FetchLike>();
const local = 'http://192.168.1.20:3552/api/app/version';
const named = 'https://arcane.example.com/api/app/version';

async function gate(): Promise<FetchLike> {
	vi.resetModules();
	const { withLocalNetworkAccess } = await import('../local-network-access');
	return withLocalNetworkAccess(base);
}

beforeEach(() => {
	native.os = 'android';
	native.version = 37;
	native.check.mockReset().mockResolvedValue(false);
	native.request.mockReset().mockResolvedValue('granted');
	base.mockReset();
});

describe('withLocalNetworkAccess', () => {
	it('asks once before the first requests and then sends them', async () => {
		const send = await gate();
		await Promise.all([send(local), send(named)]);
		await send(local);
		expect(native.request).toHaveBeenCalledExactlyOnceWith(
			'android.permission.ACCESS_LOCAL_NETWORK'
		);
		expect(base).toHaveBeenCalledTimes(3);
	});

	it('does not ask when access is already granted', async () => {
		native.check.mockResolvedValue(true);
		const send = await gate();
		await send(local);
		expect(native.request).not.toHaveBeenCalled();
		expect(base).toHaveBeenCalledOnce();
	});

	it('explains a denial for local addresses and still tries other servers', async () => {
		native.request.mockResolvedValue('denied');
		const send = await gate();
		const error = await send(local).catch((reason: unknown) => reason);
		expect(error).toBeInstanceOf(TypeError);
		expect(friendlyErrorMessage(ArcaneError.transport((error as Error).message))).toBe(
			localNetworkAccessMessage
		);
		await send(named);
		await send('http://127.0.0.1:3552/api');
		expect(base).toHaveBeenCalledTimes(2);
		expect(native.request).toHaveBeenCalledOnce();
	});

	it('notices access granted later in Settings', async () => {
		native.request.mockResolvedValue('denied');
		const send = await gate();
		await send(local).catch(() => undefined);
		native.check.mockResolvedValue(true);
		await send(local);
		expect(base).toHaveBeenCalledOnce();
	});

	it('asks again when no screen was available for the prompt', async () => {
		native.request.mockRejectedValueOnce(new Error('Not attached to an Activity'));
		const send = await gate();
		await send(local).catch(() => undefined);
		await send(local);
		expect(native.request).toHaveBeenCalledTimes(2);
		expect(base).toHaveBeenCalledOnce();
	});

	it.each([
		['android', 36],
		['ios', 27]
	])('leaves %s %i alone', async (os, version) => {
		native.os = os;
		native.version = version;
		const send = await gate();
		await send(local);
		expect(native.check).not.toHaveBeenCalled();
		expect(base).toHaveBeenCalledOnce();
	});
});
