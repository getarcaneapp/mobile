import { useAdvancedFeatures } from '@/core/advanced-features';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';

import { backendListAction } from '../dynamic-resources/dynamic-resource';
import { DynamicResourceListView } from '../dynamic-resources/dynamic-resource-list-screen';
import { gitOpsSyncEditConfig, gitOpsSyncFields, useGitOpsNavigation } from './gitops-routes';
import { GitOpsSyncDetails } from './gitops-sync-details';

const actions = [
	backendListAction({
		id: 'sync',
		title: 'Sync Now',
		systemImage: 'arrow.clockwise',
		method: 'POST',
		pathSuffix: '/{id}/sync'
	}),
	backendListAction({
		id: 'delete',
		title: 'Delete',
		systemImage: 'trash',
		method: 'DELETE',
		pathSuffix: '/{id}',
		destructive: true
	})
];

const syncsPath = (environmentID: EnvironmentID, client: ArcaneClient) =>
	client.rest.environmentPath(environmentID, 'gitops-syncs');

export function GitOpsSyncsView({
	environmentID,
	allEnvironments
}: {
	environmentID: EnvironmentID;
	allEnvironments: boolean;
}) {
	const nav = useGitOpsNavigation();
	const canManageRepositories = useClientManager((s) => s.canAccess('gitRepositories'));
	const [advanced] = useAdvancedFeatures();
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	return (
		<DynamicResourceListView
			title="GitOps"
			systemImage="arrow.triangle.branch"
			path={syncsPath}
			environmentID={environmentID}
			allEnvironments={allEnvironments}
			emptyTitle="No GitOps Syncs"
			actions={actions}
			createTitle="Create GitOps Sync"
			createFields={advanced ? gitOpsSyncFields : undefined}
			createPath={advanced ? syncsPath : undefined}
			edit={advanced ? gitOpsSyncEditConfig : undefined}
			managementDestination={canManageRepositories ? 'gitRepositories' : undefined}
			statusText={isV3 ? (item) => GitOpsSyncDetails.listStatus(item.values) : undefined}
			openDetail={(item, onChange) =>
				nav.openSync({ resource: item.value, environmentID: item.environmentID, onChange })
			}
		/>
	);
}

export function GitOpsDestination() {
	const environmentID = useClientManager((s) => s.activeEnvironmentID);
	const allEnvironments = useClientManager((s) => s.allEnvironmentsPreview);
	return (
		<GitOpsSyncsView
			key={`${environmentID}|${allEnvironments}`}
			environmentID={environmentID}
			allEnvironments={allEnvironments}
		/>
	);
}
