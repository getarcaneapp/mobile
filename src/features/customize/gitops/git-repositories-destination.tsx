import { useSettingsNavigation } from '@/features/settings/shared/settings-routes';

import {
	backendFormField,
	backendListAction,
	dynamicEditConfig,
	type BackendFormField
} from '../dynamic-resources/dynamic-resource';
import { DynamicResourceListView } from '../dynamic-resources/dynamic-resource-list-screen';
import { repositoryCredentialBody, repositoryFieldsWithCredentials } from './git-credentials-logic';
import { GitCredentialRoutes, useGitCredentialList } from './use-git-credentials';

const fields: BackendFormField[] = [
	backendFormField('name', 'Name', { required: true }),
	backendFormField('url', 'URL', {
		required: true,
		placeholder: 'https://github.com/org/repo.git'
	}),
	backendFormField('authType', 'Authentication', {
		type: { kind: 'choice', options: ['none', 'http', 'ssh'] }
	}),
	backendFormField('username', 'Username'),
	backendFormField('token', 'Token', { type: { kind: 'secure' } }),
	backendFormField('sshKey', 'SSH Key', { type: { kind: 'multiline' } }),
	backendFormField('description', 'Description')
];

const actions = [
	backendListAction({
		id: 'test',
		title: 'Test Connection',
		systemImage: 'checkmark.seal',
		method: 'POST',
		pathSuffix: '/{id}/test'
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

const editConfig = dynamicEditConfig('Edit Git Repository', fields);

const repositoriesPath = () => 'customize/git-repositories';

export function GitRepositoriesDestination() {
	const nav = useSettingsNavigation();
	const { enabled, unsupported, credentials } = useGitCredentialList();
	const formFields = credentials ? repositoryFieldsWithCredentials(fields, credentials) : fields;
	const edit = credentials
		? {
				...dynamicEditConfig('Edit Git Repository', formFields),
				prepareBody: repositoryCredentialBody
			}
		: editConfig;
	return (
		<DynamicResourceListView
			title="Git Repositories"
			systemImage="arrow.triangle.branch"
			path={repositoriesPath}
			emptyTitle="No Git Repositories"
			actions={actions}
			createTitle="Add Git Repository"
			createFields={formFields}
			createPath={repositoriesPath}
			edit={edit}
			prepareBody={credentials ? repositoryCredentialBody : undefined}
			link={
				enabled && !unsupported
					? {
							title: 'Credentials',
							systemImage: 'key',
							onPress: () => nav.push(GitCredentialRoutes.list)
						}
					: undefined
			}
		/>
	);
}
