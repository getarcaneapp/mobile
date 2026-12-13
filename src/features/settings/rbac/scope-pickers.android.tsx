import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { ResourceScopeType } from '@/sdk/models/role/ResourceScope';
import type { Role } from '@/sdk/models/role/Role';
import { FormPicker, FormTextField, FormValueRow } from '@/ui/components/form-fields';

import { M3Section, RadioGroup } from '../shared/android-material';

import {
	assignmentScopeOptions,
	environmentPickerName,
	roleDisplayName,
	type AssignmentScope
} from './rbac-models';
import { resourceScopeOptions } from './rbac-scope';
import type { AddRoleAssignmentModel } from './use-add-role-assignment';

export function RolePicker({
	roles,
	selection,
	onSelectionChange
}: {
	roles: Role[];
	selection: string;
	onSelectionChange: (id: string) => void;
}) {
	return (
		<FormPicker
			title="Role"
			selection={selection}
			onSelectionChange={onSelectionChange}
			options={[
				{ label: 'Choose…', value: '' },
				...roles.map((role) => ({ label: roleDisplayName(role), value: role.id }))
			]}
		/>
	);
}

export function ScopeSection({
	scope,
	onScopeChange,
	environments,
	environmentId,
	onEnvironmentChange,
	globalFooter,
	environmentFooter
}: {
	scope: AssignmentScope;
	onScopeChange: (scope: AssignmentScope) => void;
	environments: Environment[];
	environmentId: string;
	onEnvironmentChange: (id: string) => void;
	globalFooter: string;
	environmentFooter: string;
}) {
	return (
		<M3Section title="Scope" footer={scope === 'global' ? globalFooter : environmentFooter}>
			<RadioGroup
				options={assignmentScopeOptions.map((option) => ({
					value: option.value,
					title: option.label
				}))}
				selection={scope}
				onSelect={onScopeChange}
			/>
			{scope === 'environment' ? (
				<FormPicker
					title="Agent"
					selection={environmentId}
					onSelectionChange={onEnvironmentChange}
					options={[
						{ label: 'Choose…', value: '' },
						...environments.map((environment) => ({
							label: environmentPickerName(environment),
							value: environment.id
						}))
					]}
				/>
			) : null}
		</M3Section>
	);
}

function ResourceIdentifierField({ model }: { model: AddRoleAssignmentModel }) {
	if (model.usesProjectPicker) {
		return (
			<FormPicker
				title="Project"
				selection={model.resourceId}
				onSelectionChange={model.setResourceId}
				options={[
					{ label: 'Choose…', value: '' },
					...model.projects.map((project) => ({ label: project.name, value: project.id }))
				]}
			/>
		);
	}
	if (model.isLoadingProjects) return <FormValueRow title="Project" value="Loading…" />;
	return (
		<FormTextField
			title={`${ResourceScopeType.label(model.resourceType)} ID`}
			placeholder="Name or ID"
			text={model.resourceId}
			onChangeText={model.setResourceId}
			autocapitalization="never"
			autocorrectionDisabled
		/>
	);
}

export function ResourceScopeSection({ model }: { model: AddRoleAssignmentModel }) {
	if (!model.showsResourceScope) return null;
	return (
		<M3Section title="Resource">
			<FormPicker
				title="Applies To"
				selection={model.resourceType}
				onSelectionChange={model.setResourceType}
				options={resourceScopeOptions}
			/>
			{model.resourceType === '' ? null : <ResourceIdentifierField model={model} />}
		</M3Section>
	);
}
