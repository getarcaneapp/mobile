import assert from 'node:assert/strict';
import { describe, it, vi } from 'vite-plus/test';

vi.mock('@/theme/colors', () => ({ systemColors: {} }));

import {
	parseEnvDefaults,
	projectIsPartiallyRunning,
	projectIsRunning,
	projectLinks,
	scanComposeVariables,
	substituteComposeVariables
} from '../project-model';

describe('projectIsRunning', () => {
	it('counts the statuses the backend treats as running', () => {
		for (const status of ['running', 'Partially Running', 'deploying', 'restarting']) {
			assert.equal(projectIsRunning({ status }), true, status);
		}
		for (const status of ['stopped', 'exited', 'unknown', 'stopping']) {
			assert.equal(projectIsRunning({ status }), false, status);
		}
	});

	it('detects partially running projects', () => {
		assert.equal(projectIsPartiallyRunning({ status: 'partially running' }), true);
		assert.equal(projectIsPartiallyRunning({ status: 'running' }), false);
	});
});

describe('projectLinks', () => {
	it('uses labels, falls back to the host and skips invalid or duplicate URLs', () => {
		assert.deepEqual(
			projectLinks({
				urls: [
					{ url: 'https://docs.example.com/guide', label: ' Docs ' },
					{ url: 'https://app.example.com:8443/' },
					{ url: 'https://app.example.com:8443/', label: 'Dup' },
					{ url: 'ftp://files.example.com' },
					{ url: 'not a url' }
				]
			}),
			[
				{ url: 'https://docs.example.com/guide', title: 'Docs' },
				{ url: 'https://app.example.com:8443/', title: 'app.example.com:8443' }
			]
		);
	});
});

describe('Compose variables', () => {
	it('scans and substitutes the same variables', () => {
		const source = '${A:-x} ${B?needed} ${A} ${1C} $D';
		const { order, defaults } = scanComposeVariables(source, 'A=env\n');
		assert.deepEqual(order, ['A', 'B']);
		assert.deepEqual(defaults, { A: 'x', B: 'needed' });
		assert.equal(substituteComposeVariables(source, { B: '$&' }, defaults), 'x $& x ${1C} $D');
	});

	it('reads defaults with any line ending', () => {
		assert.deepEqual(parseEnvDefaults('A=1\r\n\r\nB="2"\rC=3\n# D=4'), { A: '1', B: '2', C: '3' });
	});
});
