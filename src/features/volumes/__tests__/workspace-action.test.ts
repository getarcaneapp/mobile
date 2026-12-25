import { expect, it } from 'vite-plus/test';

import { workspaceActionParam } from '../workspace-action';

it('accepts only actions the workspace sheet can perform', () => {
	expect(workspaceActionParam('rename')).toBe('rename');
	expect(workspaceActionParam('move')).toBe('move');
	expect(workspaceActionParam('delete')).toBe('create_file');
	expect(workspaceActionParam('nonsense')).toBe('create_file');
	expect(workspaceActionParam(undefined)).toBe('create_file');
});
