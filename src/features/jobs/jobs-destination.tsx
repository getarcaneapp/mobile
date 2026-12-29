import { useClientManager } from '@/stores/client-manager';

import { JobsListView } from './jobs-list-screen';

export function JobsDestination() {
	const environmentID = useClientManager((s) => s.activeEnvironmentID);
	const allEnvironments = useClientManager((s) => s.allEnvironmentsPreview);
	return (
		<JobsListView
			key={`${environmentID}|${allEnvironments}`}
			environmentID={environmentID}
			allEnvironments={allEnvironments}
		/>
	);
}
