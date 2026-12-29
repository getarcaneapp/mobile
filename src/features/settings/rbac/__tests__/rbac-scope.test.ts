import { describe, expect, it } from 'vite-plus/test';

import {
	environmentsWithProjectScopes,
	manualAssignmentInputs,
	mappingSourceLabel,
	mergedMemberIDs,
	projectNameKey,
	resourceScopeCaption,
	resourceScopeOptions,
	sourceCaption,
	toAssignmentInput,
	toggledSelection,
	withAddedAssignment,
	withoutAssignment,
	type ScopedAssignment
} from '../rbac-scope';

const assignments: ScopedAssignment[] = [
	{ id: 'a1', roleId: 'role_viewer', source: 'manual' },
	{ id: 'a2', roleId: 'role_editor', environmentId: 'e1', source: 'manual' },
	{
		id: 'a3',
		roleId: 'role_admin',
		environmentId: 'e1',
		resourceType: 'project',
		resourceId: 'p1',
		source: 'manual'
	},
	{ id: 'a4', roleId: 'role_admin', source: 'oidc' },
	{ id: 'a5', roleId: 'role_viewer', environmentId: 'e2', source: 'ldap' }
];

describe('assignment inputs', () => {
	it('keeps only manual assignments with their resource scope', () => {
		expect(manualAssignmentInputs(assignments)).toEqual([
			{ roleId: 'role_viewer' },
			{ roleId: 'role_editor', environmentId: 'e1' },
			{ roleId: 'role_admin', environmentId: 'e1', resourceType: 'project', resourceId: 'p1' }
		]);
	});

	it('drops resource scopes without an environment or identifier', () => {
		expect(toAssignmentInput({ roleId: 'r', resourceType: 'project', resourceId: 'p1' })).toEqual({
			roleId: 'r'
		});
		expect(
			toAssignmentInput({
				roleId: 'r',
				environmentId: 'e1',
				resourceType: 'project',
				resourceId: ''
			})
		).toEqual({ roleId: 'r', environmentId: 'e1' });
	});

	it('adds a new assignment once', () => {
		const added = withAddedAssignment(assignments, {
			roleId: 'role_admin',
			environmentId: 'e1',
			resourceType: 'project',
			resourceId: 'p2'
		});
		expect(added).toHaveLength(4);
		expect(added[3]).toEqual({
			roleId: 'role_admin',
			environmentId: 'e1',
			resourceType: 'project',
			resourceId: 'p2'
		});
		const duplicate = withAddedAssignment(assignments, {
			roleId: 'role_admin',
			environmentId: 'e1',
			resourceType: 'project',
			resourceId: 'p1'
		});
		expect(duplicate).toHaveLength(3);
	});

	it('treats a resource-scoped role as distinct from the environment-wide one', () => {
		const added = withAddedAssignment(assignments, { roleId: 'role_admin', environmentId: 'e1' });
		expect(added).toHaveLength(4);
	});

	it('removes by assignment ID and keeps synced rows out of the payload', () => {
		expect(withoutAssignment(assignments, 'a2')).toEqual([
			{ roleId: 'role_viewer' },
			{ roleId: 'role_admin', environmentId: 'e1', resourceType: 'project', resourceId: 'p1' }
		]);
	});
});

describe('captions', () => {
	it('labels synced sources', () => {
		expect(sourceCaption('oidc')).toBe('From SSO');
		expect(sourceCaption('ldap')).toBe('From LDAP');
		expect(sourceCaption('manual')).toBeUndefined();
	});

	it('labels where an OIDC role mapping comes from', () => {
		expect(mappingSourceLabel('manual')).toBe('Manual');
		expect(mappingSourceLabel('env')).toBe('Environment variable');
		expect(mappingSourceLabel('other')).toBe('other');
	});

	it('names project scopes when the project is known', () => {
		const names = new Map([[projectNameKey('e1', 'p1'), 'web']]);
		const captions = assignments.map((assignment) => resourceScopeCaption(assignment, names));
		const unnamed = assignments.map((assignment) => resourceScopeCaption(assignment, new Map()));
		expect(captions[2]).toBe('Project: web');
		expect(unnamed[2]).toBe('Project: p1');
		expect(
			resourceScopeCaption(
				{ environmentId: 'e1', resourceType: 'container', resourceId: 'db' },
				names
			)
		).toBe('Container: db');
		expect(captions[1]).toBeUndefined();
	});

	it('collects environments that need project names', () => {
		expect(environmentsWithProjectScopes(assignments)).toEqual(['e1']);
	});

	it('offers every resource type after the environment-wide choice', () => {
		expect(resourceScopeOptions.map((option) => option.value)).toEqual([
			'',
			'project',
			'container',
			'volume',
			'network',
			'image',
			'gitops'
		]);
	});
});

describe('member selection', () => {
	it('merges added members after the existing manual members', () => {
		expect(mergedMemberIDs(['u1', 'u2'], new Set(['u3', 'u1']))).toEqual(['u1', 'u2', 'u3']);
	});

	it('toggles without mutating the original set', () => {
		const original = new Set(['u1']);
		expect([...toggledSelection(original, 'u2')]).toEqual(['u1', 'u2']);
		expect([...toggledSelection(original, 'u1')]).toEqual([]);
		expect([...original]).toEqual(['u1']);
	});
});
