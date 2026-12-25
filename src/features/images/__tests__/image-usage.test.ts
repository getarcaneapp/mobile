import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import { ProjectDetails } from '@/sdk/models/project/Project';

import { imageUsageGroups, imageUsageSubtitle, resolveUsageProject } from '../image-usage';

const container = (id: string, labels: Record<string, string>) =>
	ContainerSummary.make({
		id,
		image: 'nginx',
		imageId: 'sha256:1',
		state: 'running',
		status: 'Up',
		labels
	});

const project = (id: string, name: string, extra: Partial<ProjectDetails> = {}) =>
	ProjectDetails.make({
		id,
		name,
		path: `/p/${name}`,
		status: 'running',
		createdAt: '',
		updatedAt: '',
		...extra
	});

describe('image usage', () => {
	it('groups containers by compose project and swarm stack', () => {
		const groups = imageUsageGroups([
			container('a', { 'com.docker.compose.project': 'web' }),
			container('b', { 'com.docker.stack.namespace': 'monitoring' }),
			container('c', {}),
			container('d', { 'com.docker.compose.project': 'web' })
		]);
		assert.deepEqual(
			groups.map((group) => [group.kind, group.name, group.containers.length]),
			[
				['stack', 'monitoring', 1],
				['project', 'web', 2]
			]
		);
		assert.deepEqual(
			groups.map((group) => imageUsageSubtitle(group, group.kind === 'stack' ? undefined : false)),
			['Swarm Stack · 1 container', 'Project · 2 containers · Not registered in Arcane']
		);
	});

	it('resolves projects by runtime container, then by name', () => {
		const group = { name: 'web', containers: [container('a', {})] };
		const runtime = project('1', 'Website', {
			runtimeServices: [{ name: 'web', image: 'nginx', status: 'running', containerId: 'a' }]
		});
		assert.equal(resolveUsageProject(group, [runtime, project('2', 'web')])?.id, '1');
		assert.equal(resolveUsageProject(group, [project('2', 'Web')])?.id, '2');
		assert.equal(resolveUsageProject(group, [project('3', 'other', { dirName: 'W.eb' })])?.id, '3');
		assert.equal(resolveUsageProject(group, [project('2', 'web'), project('4', 'web')]), undefined);
		assert.equal(resolveUsageProject(group, []), undefined);
	});
});
