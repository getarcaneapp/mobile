import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import { analyzeQuadlet, applyQuadletFix, hasQuadletErrors } from '../quadlet-analysis';

const messages = (source: string, type = 'container') =>
	analyzeQuadlet(source, type).map((diagnostic) => diagnostic.message);

describe('analyzeQuadlet', () => {
	it('accepts a valid container', () => {
		const source =
			'[Unit]\nDescription=Web\n\n[Container]\nImage=nginx\nPublishPort=8080:80\n\n[Service]\nRestart=always\n\n[Install]\nWantedBy=default.target\n';
		assert.deepEqual(analyzeQuadlet(source, 'container'), []);
	});

	it('requires the main section and its directives', () => {
		assert.deepEqual(messages('[Unit]\nDescription=x\n'), [
			'A .container file needs a [Container] section.'
		]);
		assert.deepEqual(messages('[Kube]\nNetwork=host\n', 'kube'), ['Set Yaml in [Kube].']);
		assert.deepEqual(messages('[Container]\nExec=sleep\n'), [
			'Set either Image or Rootfs in [Container], not both.'
		]);
		assert.deepEqual(messages('[Container]\nImage=a\nRootfs=/r\n'), [
			'Set either Image or Rootfs in [Container], not both.'
		]);
	});

	it('flags misplaced sections and stray lines', () => {
		const result = analyzeQuadlet(
			'Image=x\n[Pod]\n[Container]\nImage=x\n[X-Custom]\nFoo=1\n',
			'container'
		);
		assert.deepEqual(
			result.map((d) => [d.line, d.severity, d.message]),
			[
				[1, 'error', 'Expected a section header or a Key=value directive.'],
				[2, 'warning', '[Pod] does not belong in a .container file.']
			]
		);
	});

	it('suggests a one-character typo fix', () => {
		const source = '[Container]\nImage=x\nPublshPort=80\n';
		const [diagnostic] = analyzeQuadlet(source, 'container');
		assert.equal(diagnostic?.fix, 'PublishPort');
		assert.equal(diagnostic?.line, 3);
		assert.ok(diagnostic);
		assert.equal(applyQuadletFix(source, diagnostic), '[Container]\nImage=x\nPublishPort=80\n');
		assert.equal(
			analyzeQuadlet('[Container]\nImage=x\nWhatever=1\n', 'container')[0]?.fix,
			undefined
		);
	});

	it('ignores unknown systemd directives without a close match', () => {
		assert.deepEqual(messages('[Container]\nImage=x\n[Service]\nLimitNOFILE=1\n'), []);
		assert.deepEqual(messages('[Container]\nImage=x\n[Quadlet]\nFoo=1\n'), [
			'Unknown directive Foo in [Quadlet]. Check the agent’s Podman version.'
		]);
	});

	it('checks values', () => {
		assert.deepEqual(messages('[Container]\nImage=x\nReadOnly=maybe\n'), [
			'Expected one of: true, false.'
		]);
		assert.equal(
			hasQuadletErrors(analyzeQuadlet('[Container]\nImage=x\nReadOnly=yes\n', 'container')),
			false
		);
		assert.equal(
			messages('[Container]\nImage=x\n[Service]\nRestart=sometimes\n')[0]?.startsWith(
				'Expected one of: no,'
			),
			true
		);
		assert.equal(messages('[Container]\nImage=x\nPublishPort=abc\n').length, 1);
		assert.deepEqual(messages('[Container]\nImage=x\nPublishPort=127.0.0.1:8080:80/udp\n'), []);
		assert.deepEqual(messages('[Container]\nImage=x\nPublishPort=$PORT\n'), []);
	});

	it('skips comments and continuation lines', () => {
		assert.deepEqual(
			messages('# c\n[Container]\n; c\nImage=x\nExec=a \\\n  not a directive\n'),
			[]
		);
	});

	it('reports lines that are neither a header nor a directive', () => {
		for (const line of ['[]', '[a]b]', 'a b=1', '=x', 'word'])
			assert.deepEqual(messages(`[Container]\nImage=x\n${line}\n`), [
				'Expected a section header or a Key=value directive.'
			]);
	});
});
