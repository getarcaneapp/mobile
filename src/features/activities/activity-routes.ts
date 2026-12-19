import { createRoutePayloads } from '@/core/route-payloads';
import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import {
	useIsInActivityCenterStack,
	useTabStackGroup
} from '@/features/navigation/tab-stack-group';

import type { Activity } from '@/sdk/models/activity/Activity';
import type { ActivityCenterStore } from '@/stores/activity-center-store';

import { ActivityDisplay } from './activity-display';

export type ActivityRoutePayload = { activity: Activity; sharedStore?: ActivityCenterStore };

export const activityRoutePayloads = createRoutePayloads<ActivityRoutePayload>('a');

export function useActivityNavigation() {
	const router = useRouter();
	const group = useTabStackGroup('(more)');
	const base = useIsInActivityCenterStack()
		? `/(tabs)/${group}/activity-center`
		: `/(tabs)/${group}`;
	return useMemo(
		() => ({
			openActivity(activity: Activity, sharedStore?: ActivityCenterStore) {
				const token = activityRoutePayloads.put({ activity, sharedStore });
				const envID = encodeURIComponent(ActivityDisplay.sourceEnvironmentKey(activity));
				router.push(
					`${base}/activity/${encodeURIComponent(activity.id)}?envID=${envID}&token=${token}` as Href
				);
			}
		}),
		[router, base]
	);
}
