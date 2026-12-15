import assert from 'node:assert/strict';
import { describe, it } from 'vite-plus/test';

import {
	containerTerminalPath,
	terminalQuery,
	terminalResizeFrame
} from '@/sdk/streaming/TerminalSession';

import {
	attachConfirmation,
	attachNotice,
	attachRouteParams,
	attachSupport,
	canSendInput,
	parseAttachRouteParams,
	usesRawInput
} from '../terminal-mode';

describe('containerTerminalPath', () => {
	it('builds exec and attach websocket paths', () => {
		assert.equal(containerTerminalPath('abc', 'exec'), 'ws/containers/abc/terminal');
		assert.equal(containerTerminalPath('a/b c', 'attach'), 'ws/containers/a%2Fb%20c/attach');
	});

	it('keeps the exec query and resize frame', () => {
		assert.deepEqual(terminalQuery('/bin/sh', { cols: 0, rows: 99.7 }), [
			{ name: 'shell', value: '/bin/sh' },
			{ name: 'cols', value: '1' },
			{ name: 'rows', value: '99' }
		]);
		assert.equal(
			terminalResizeFrame({ cols: 80, rows: 24 }),
			'{"type":"resize","cols":80,"rows":24}'
		);
	});
});

describe('attachSupport', () => {
	it('requires v3 and a server that reports openStdin', () => {
		assert.equal(attachSupport('legacy', { openStdin: true, tty: true }), undefined);
		assert.equal(attachSupport('v3', { tty: true }), undefined);
		assert.equal(attachSupport('v3', undefined), undefined);
	});

	it('maps tty, stdin and stdinOnce', () => {
		assert.deepEqual(attachSupport('v3', { tty: true, openStdin: true, stdinOnce: false }), {
			tty: true,
			stdin: true,
			stdinOnce: false
		});
		assert.deepEqual(attachSupport('v3', { tty: false, openStdin: false, stdinOnce: true }), {
			tty: false,
			stdin: false,
			stdinOnce: false
		});
	});
});

describe('attach input rules', () => {
	it('exec always sends raw input', () => {
		assert.equal(canSendInput(undefined), true);
		assert.equal(usesRawInput(undefined), true);
	});

	it('read-only attach sends nothing', () => {
		const support = { tty: true, stdin: false, stdinOnce: false };
		assert.equal(canSendInput(support), false);
		assert.equal(usesRawInput(support), false);
		assert.match(attachNotice(support), /Read-only/);
	});

	it('non-TTY attach sends lines only', () => {
		const support = { tty: false, stdin: true, stdinOnce: false };
		assert.equal(canSendInput(support), true);
		assert.equal(usesRawInput(support), false);
	});

	it('warns about shared consoles and stdinOnce', () => {
		assert.match(attachNotice({ tty: true, stdin: true, stdinOnce: false }), /main process/);
		const once = attachConfirmation({ tty: true, stdin: true, stdinOnce: true });
		assert.match(once, /may stop the container/);
		assert.match(once, /detaches without stopping/);
	});
});

describe('attach route params', () => {
	it('round-trips through route params', () => {
		const support = { tty: false, stdin: true, stdinOnce: true };
		assert.deepEqual(parseAttachRouteParams(attachRouteParams(support)), support);
	});

	it('treats missing mode as exec', () => {
		assert.equal(parseAttachRouteParams({ tty: '1', stdin: '1' }), undefined);
	});
});
