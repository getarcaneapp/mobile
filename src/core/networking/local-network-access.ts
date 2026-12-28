import { PermissionsAndroid, Platform, type Permission } from 'react-native';

import { localNetworkAccessMessage } from '@/core/errors';
import type { FetchLike } from '@/sdk/http/fetching';

import { hostOf, isLocalNetworkHost } from './server-identity';

const permission = 'android.permission.ACCESS_LOCAL_NETWORK' as Permission;
const firstEnforcedAPILevel = 37;

const isEnforced = () =>
	Platform.OS === 'android' && Number(Platform.Version) >= firstEnforcedAPILevel;

let granted = false;
let request: Promise<boolean> | undefined;

async function askOnce(): Promise<boolean> {
	try {
		return (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
	} catch {
		request = undefined;
		return false;
	}
}

async function hasLocalNetworkAccess(): Promise<boolean> {
	if (granted || !isEnforced()) return true;
	granted = await PermissionsAndroid.check(permission);
	if (granted) return true;
	request ??= askOnce();
	granted = await request;
	return granted;
}

function isBlockedHost(url: string): boolean {
	const host = hostOf(url);
	if (host === undefined || !isLocalNetworkHost(host)) return false;
	return host !== 'localhost' && !host.startsWith('127.') && host !== '::1';
}

export function withLocalNetworkAccess(base: FetchLike): FetchLike {
	return async (input, init) => {
		if (!(await hasLocalNetworkAccess()) && isBlockedHost(input))
			throw new TypeError(localNetworkAccessMessage);
		return base(input, init);
	};
}
