import { describe, expect, it } from 'vite-plus/test';

import { ProjectDetails } from '@/sdk/models/project/Project';

import {
	containerEditBlock,
	containerEditBlockMessage,
	matchOwningProject
} from '../container-edit-block';

const project = (id: string, name: string, extra: Partial<ProjectDetails> = {}) =>
	ProjectDetails.make({
		id,
		name,
		path: `/projects/${name}`,
		status: 'running',
		createdAt: '',
		updatedAt: '',
		...extra
	});

const running = (containerId: string): Partial<ProjectDetails> => ({
	runtimeServices: [{ name: 'app', image: 'nginx', status: 'running', containerId }]
});

describe('containerEditBlock', () => {
	it('separates project containers from the container running Arcane', () => {
		expect(containerEditBlock({})).toBeUndefined();
		expect(containerEditBlock({ isCompose: true, composeProject: ' web ' })).toEqual({
			kind: 'project',
			composeProject: 'web'
		});
		expect(containerEditBlock({ editDisabled: true })).toEqual({ kind: 'arcane' });
		expect(
			containerEditBlock({ isCompose: true, composeProject: 'arcane', editDisabled: true })
		).toEqual({ kind: 'project', composeProject: 'arcane' });
	});
});

describe('matchOwningProject', () => {
	it('prefers the project running the container over one with the same name', () => {
		const owner = project('1', 'Website', running('c1'));
		expect(matchOwningProject('c1', 'web', [project('2', 'web'), owner])).toEqual({
			kind: 'found',
			project: owner
		});
	});

	it('matches the compose name exactly', () => {
		const web = project('1', 'Web Stack');
		const named = project('2', 'Shop', { composeName: 'shop-prod' });
		const projects = [project('3', 'webstack-2'), web, project('4', 'my-webstack'), named];
		expect(matchOwningProject('c1', 'webstack', projects)).toEqual({ kind: 'found', project: web });
		expect(matchOwningProject('c1', 'shop-prod', projects)).toEqual({
			kind: 'found',
			project: named
		});
	});

	it('ignores the display name when the project has its own compose name', () => {
		const renamed = project('1', 'Shop', { composeName: 'shop-prod' });
		const shop = project('2', 'Storefront', { composeName: 'shop' });
		expect(matchOwningProject('c1', 'shop', [renamed])).toEqual({ kind: 'missing' });
		expect(matchOwningProject('c1', 'shop', [renamed, shop])).toEqual({
			kind: 'found',
			project: shop
		});
	});

	it('does not open a similar name or a shared directory name', () => {
		const projects = [
			project('1', 'web-stack-2'),
			project('2', 'my-web-stack'),
			project('3', 'api', { dirName: 'web-stack' })
		];
		expect(matchOwningProject('c1', 'web-stack', projects)).toEqual({ kind: 'missing' });
		expect(matchOwningProject('c1', 'web-stack', [])).toEqual({ kind: 'missing' });
	});

	it('reports several matches instead of guessing', () => {
		const projects = [project('1', 'web'), project('2', 'Web')];
		expect(matchOwningProject('c1', 'web', projects)).toEqual({ kind: 'ambiguous' });
	});
});

describe('containerEditBlockMessage', () => {
	const block = { kind: 'project', composeProject: 'web' } as const;

	it('explains why the project cannot be opened', () => {
		expect(containerEditBlockMessage(block, false, { kind: 'loading' })).toContain('permission');
		expect(containerEditBlockMessage(block, true, { kind: 'missing' })).toContain('outside Arcane');
		expect(containerEditBlockMessage(block, true, { kind: 'ambiguous' })).toContain(
			'more than one'
		);
		expect(
			containerEditBlockMessage(block, true, { kind: 'failed', message: 'Server error' })
		).toContain('Server error');
	});

	it('does not mention a project for the container running Arcane', () => {
		const message = containerEditBlockMessage({ kind: 'arcane' }, true, { kind: 'loading' });
		expect(message).not.toContain('project');
	});
});
