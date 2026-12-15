import { Picker, Section, Text } from '@expo/ui/swift-ui';
import { tag, tint } from '@expo/ui/swift-ui/modifiers';
import { colors } from '@/theme/colors';

import type { Environment } from '@/sdk/models/environment/EnvironmentModel';
import { ResourceScopeType } from '@/sdk/models/role/ResourceScope';
import type { Role } from '@/sdk/models/role/Role';
import { FormTextField, FormValueRow } from '@/ui/components/form-fields';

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
		<Picker
			label="Role"
			selection={selection}
			onSelectionChange={onSelectionChange}
			modifiers={[tint(colors.secondaryLabel)]}
		>
			<Text modifiers={[tag('')]}>Choose…</Text>
			{roles.map((role) => (
				<Text key={role.id} modifiers={[tag(role.id)]}>
					{roleDisplayName(role)}
				</Text>
			))}
		</Picker>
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
		<Section
			header={<Text>Scope</Text>}
			footer={<Text>{scope === 'global' ? globalFooter : environmentFooter}</Text>}
		>
			<Picker
				label="Scope"
				selection={scope}
				onSelectionChange={onScopeChange}
				modifiers={[tint(colors.secondaryLabel)]}
			>
				{assignmentScopeOptions.map((option) => (
					<Text key={option.value} modifiers={[tag(option.value)]}>
						{option.label}
					</Text>
				))}
			</Picker>
			{scope === 'environment' ? (
				<Picker
					label="Agent"
					selection={environmentId}
					onSelectionChange={onEnvironmentChange}
					modifiers={[tint(colors.secondaryLabel)]}
				>
					<Text modifiers={[tag('')]}>Choose…</Text>
					{environments.map((environment) => (
						<Text key={environment.id} modifiers={[tag(environment.id)]}>
							{environmentPickerName(environment)}
						</Text>
					))}
				</Picker>
			) : null}
		</Section>
	);
}

function ResourceIdentifierField({ model }: { model: AddRoleAssignmentModel }) {
	if (model.usesProjectPicker) {
		return (
			<Picker
				label="Project"
				selection={model.resourceId}
				onSelectionChange={model.setResourceId}
				modifiers={[tint(colors.secondaryLabel)]}
			>
				<Text modifiers={[tag('')]}>Choose…</Text>
				{model.projects.map((project) => (
					<Text key={project.id} modifiers={[tag(project.id)]}>
						{project.name}
					</Text>
				))}
			</Picker>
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
		<Section title="Resource">
			<Picker
				label="Applies To"
				modifiers={[tint(colors.secondaryLabel)]}
				selection={model.resourceType}
				onSelectionChange={model.setResourceType}
			>
				{resourceScopeOptions.map((option) => (
					<Text key={option.value || 'all'} modifiers={[tag(option.value)]}>
						{option.label}
					</Text>
				))}
			</Picker>
			{model.resourceType === '' ? null : <ResourceIdentifierField model={model} />}
		</Section>
	);
}
