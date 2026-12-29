import { useLocalSearchParams } from 'expo-router';

import { JobsListView } from '@/features/jobs/jobs-list-screen';

export default function Route() {
	const { id = '0' } = useLocalSearchParams<{ id?: string }>();
	return <JobsListView key={id} environmentID={id} allEnvironments={false} />;
}
