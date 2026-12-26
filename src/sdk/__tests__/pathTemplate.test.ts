import { describe, expect, it } from 'vite-plus/test';

import { fillPath, matchPath, pathTemplate } from '../client/pathTemplate';

function translate(from: string, to: string, path: string) {
	const params = matchPath(pathTemplate(from), path.split('/'));
	return params && fillPath(pathTemplate(to), params);
}

describe('path templates', () => {
	it('captures one non-empty segment per parameter', () => {
		expect(translate('jobs/:id/runs/:run', 'x/:run/:id', 'jobs/a%2Fb/runs/1,2:3.c')).toBe(
			'x/1,2:3.c/a%2Fb'
		);
		expect(translate('jobs/:id', 'x/:id', 'jobs/')).toBeUndefined();
		expect(translate('jobs/:id', 'x/:id', 'jobs')).toBeUndefined();
		expect(translate('jobs/:id', 'x/:id', 'jobs/a/b')).toBeUndefined();
	});

	it('limits a parameter to its options', () => {
		const template = pathTemplate('pods/:id/:action(start|stop)');
		expect(matchPath(template, ['pods', 'web', 'stop'])).toEqual({ id: 'web', action: 'stop' });
		expect(matchPath(template, ['pods', 'web', 'kill'])).toBeUndefined();
	});

	it('keeps the rest of the path as it is', () => {
		expect(translate('keys/*', 'k/*', 'keys')).toBe('k');
		expect(translate('keys/*', 'k/*', 'keys/a//b')).toBe('k/a//b');
		expect(translate('keys/*', 'k/*', 'keysmith')).toBeUndefined();
		expect(translate('images/+', 'i/+', 'images')).toBeUndefined();
		expect(translate('images/+', 'i/+', 'images/a/b')).toBe('i/a/b');
	});

	it('does not treat captured text as a template', () => {
		expect(translate('jobs/:id/*', 'x/:id/*', 'jobs/:id/*/+')).toBe('x/:id/*/+');
	});
});
