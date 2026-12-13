import { describe, expect, it } from 'vite-plus/test';

import { eventResourceLink } from '../event-resource-link';

const event = (overrides: Partial<Parameters<typeof eventResourceLink>[0]> = {}) => ({
	type: 'container.start',
	resourceType: 'container',
	resourceId: 'abc123',
	resourceName: 'web',
	environmentId: '0',
	...overrides
});

describe('eventResourceLink', () => {
	it('links containers, projects, volumes and networks to their detail route', () => {
		expect(eventResourceLink(event())?.path).toBe('container/abc123');
		expect(eventResourceLink(event({ resourceType: 'network', resourceId: 'net 1' }))?.path).toBe(
			'network/net%201'
		);
		expect(eventResourceLink(event({ resourceType: 'volume', resourceId: 'data' }))?.path).toBe(
			'volume/data'
		);
		const project = eventResourceLink(
			event({ resourceType: 'project', resourceId: 'p1', resourceName: 'stack' })
		);
		expect(project?.path).toBe('project/p1');
		expect(project?.params).toEqual({ envID: '0', name: 'stack' });
	});

	it('only links images by digest ID', () => {
		expect(eventResourceLink(event({ resourceType: 'image', resourceId: 'nginx:latest' }))).toBe(
			undefined
		);
		expect(
			eventResourceLink(event({ resourceType: 'image', resourceId: 'sha256:deadbeef' }))?.path
		).toBe('image/sha256%3Adeadbeef');
	});

	it('skips deletions, unknown types and events without an agent', () => {
		expect(eventResourceLink(event({ type: 'container.delete' }))).toBe(undefined);
		expect(eventResourceLink(event({ resourceType: 'user' }))).toBe(undefined);
		expect(eventResourceLink(event({ environmentId: undefined }))).toBe(undefined);
		expect(eventResourceLink(event({ resourceId: '  ' }))).toBe(undefined);
	});
});
