import { router, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { Keys, storage } from '@/core/storage';
import {
	useIsInActivityCenterStack,
	useTabStackGroup
} from '@/features/navigation/tab-stack-group';

const validTabGroups = new Set([
	'dashboard',
	'updates',
	'projects',
	'containers',
	'images',
	'networks',
	'volumes',
	'events',
	'swarm'
]);

const sheetPath = 'deployment-activity';

export function openCurrentTabOperationSheet() {
	const tabID = storage.string(Keys.lastSelectedTabID);
	const group = tabID && validTabGroups.has(tabID) ? `(${tabID})` : '(more)';
	router.push(`/(tabs)/${group}/${sheetPath}` as Href);
}

export function useOperationSheet() {
	const tabRouter = useRouter();
	const group = useTabStackGroup('(more)');
	const inActivityCenter = useIsInActivityCenterStack();
	return useCallback(() => {
		const path = inActivityCenter
			? `/(tabs)/${group}/activity-center/${sheetPath}`
			: `/(tabs)/${group}/${sheetPath}`;
		tabRouter.push(path as Href);
	}, [tabRouter, group, inActivityCenter]);
}
