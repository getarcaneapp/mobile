import {
	settingsPayloads,
	useSettingsNavigation
} from '@/features/settings/shared/settings-routes';
import type { EnvironmentID } from '@/sdk/client/environment';

import {
	backendFormField,
	dynamicEditConfig,
	type BackendFormField,
	type DynamicResource,
	type JSONObject
} from '../dynamic-resources/dynamic-resource';
import { gitOpsRedeployPolicyLabels, GitOpsSyncDetails } from './gitops-sync-details';

export const gitOpsSyncFields: BackendFormField[] = [
	backendFormField('name', 'Name', { required: true }),
	backendFormField('repositoryId', 'Repository ID', { required: true }),
	backendFormField('branch', 'Branch', { required: true, placeholder: 'main' }),
	backendFormField('composePath', 'Compose Path', { required: true, placeholder: 'compose.yaml' }),
	backendFormField('autoSync', 'Auto Sync', { type: { kind: 'toggle' } })
];

export const gitOpsSyncEditConfig = dynamicEditConfig('Edit GitOps Sync', gitOpsSyncFields);

export function gitOpsSyncEditFields(
	values: JSONObject,
	sync: GitOpsSyncDetails
): BackendFormField[] {
	if (!Object.prototype.hasOwnProperty.call(values, 'redeployPolicy')) return gitOpsSyncFields;
	const fields = [...gitOpsSyncFields];
	if (sync.mode === 'deploy') {
		fields.push(
			backendFormField('composeOverridePath', 'Compose Override Path', {
				placeholder: 'compose.override.yaml',
				clearable: true
			})
		);
	}
	if (sync.mode !== 'backup') {
		fields.push(
			backendFormField('envContent', 'Environment Variables', {
				type: { kind: 'multiline' },
				placeholder: 'KEY=VALUE',
				clearable: true
			}),
			backendFormField('redeployPolicy', 'Redeploy After Sync', {
				type: {
					kind: 'choice',
					options: GitOpsSyncDetails.redeployPolicyOptions(sync),
					labels: gitOpsRedeployPolicyLabels
				}
			})
		);
	}
	return fields;
}

export const GitOpsRoutes = {
	sync: 'settings/customize/gitops-sync'
} as const;

export interface GitOpsSyncPayload {
	resource: DynamicResource;
	environmentID: EnvironmentID;
	onChange: () => void;
}

export function useGitOpsNavigation() {
	const nav = useSettingsNavigation();
	return {
		...nav,
		openSync(payload: GitOpsSyncPayload) {
			nav.push(GitOpsRoutes.sync, {
				id: payload.resource.id,
				envID: payload.environmentID,
				token: settingsPayloads.put(payload)
			});
		}
	};
}
