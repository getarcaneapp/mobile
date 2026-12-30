import { hasPermission } from '@/core/auth/permissions';
import { useActivityNavigation } from '@/features/activities/activity-routes';
import type { EnvironmentID } from '@/sdk/client/environment';
import { Activity } from '@/sdk/models/activity/Activity';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { useResourceMutationStore } from '@/stores/resource-mutation-store';

import { projectIsRunning } from './project-model';
import { useProjectNavigation, type ProjectTransferPayload } from './project-routes';

export function useOpenProjectTransfer() {
	const nav = useProjectNavigation();
	const activityNav = useActivityNavigation();
	return (
		environmentID: EnvironmentID,
		project: ProjectDetails,
		initial?: ProjectTransferPayload['initial']
	) =>
		nav.openTransfer(environmentID, project.id, {
			projectName: project.name,
			sourceRunning: projectIsRunning(project),
			initial,
			onStarted: (activityId) => {
				useResourceMutationStore.getState().markChanged('projects', environmentID);
				if (activityId === '' || !hasPermission('activities:read', environmentID)) return;
				activityNav.openActivity(Activity.placeholder(activityId, environmentID));
			}
		});
}
