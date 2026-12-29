import { useRouter, type Href } from 'expo-router';
import { useMemo } from 'react';
import { useTabStackGroup } from '@/features/navigation/tab-stack-group';

import { jobItemCache, type JobItem } from './job-model';

export function useJobsNavigation() {
	const router = useRouter();
	const group = useTabStackGroup('(more)');
	return useMemo(
		() => ({
			openDetail(item: JobItem) {
				jobItemCache.set(item);
				const id = encodeURIComponent(item.value.id);
				const agent = `envID=${encodeURIComponent(item.environmentID)}`;
				const name =
					item.environmentName === undefined
						? ''
						: `&envName=${encodeURIComponent(item.environmentName)}`;
				router.push(`/(tabs)/${group}/job/${id}?${agent}${name}` as Href);
			}
		}),
		[router, group]
	);
}
