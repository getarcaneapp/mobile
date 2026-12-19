import { createRoutePayloads } from '@/core/route-payloads';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';

import { useTabStackGroup } from '@/features/navigation/tab-stack-group';

export const settingsPayloads = createRoutePayloads('s');

export type RouteParams = Record<string, string | undefined>;

function query(params: RouteParams) {
	const entries = Object.entries(params).filter(
		(entry): entry is [string, string] => entry[1] !== undefined
	);
	return entries.length === 0
		? ''
		: `?${entries.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

export function useSettingsNavigation() {
	const router = useRouter();
	const group = useTabStackGroup();
	return useMemo(() => {
		const href = (path: string, params: RouteParams = {}) =>
			`/(tabs)/${group}/${path}${query(params)}` as Href;
		return {
			router,
			href,
			push: (path: string, params: RouteParams = {}) => {
				router.push(href(path, params));
			},
			back: () => {
				if (router.canGoBack()) router.back();
			}
		};
	}, [router, group]);
}
