import { describe, expect, it } from 'vite-plus/test';

import { parseAnsi, stripAnsi } from '@/core/ansi-text';
import { LogViewerStore } from '@/stores/log-viewer-store';

const esc = '\u001b';

describe('ansi text', () => {
	it('strips the codes and keeps their colors as spans', () => {
		const line = `${esc}[2mJan 01 08:39:23${esc}[0m ${esc}[93mWRN${esc}[0m The "v" variable`;
		expect(parseAnsi(line)).toEqual({
			text: 'Jan 01 08:39:23 WRN The "v" variable',
			spans: [
				{ text: 'Jan 01 08:39:23', isDim: true },
				{ text: ' ' },
				{ text: 'WRN', color: 'yellow' },
				{ text: ' The "v" variable' }
			]
		});
	});

	it('reads combined, 256-color and true-color codes', () => {
		expect(parseAnsi(`${esc}[1;31mfail${esc}[22m!`).spans).toEqual([
			{ text: 'fail', color: 'red', isBold: true },
			{ text: '!', color: 'red' }
		]);
		expect(parseAnsi(`${esc}[38;5;208morange`).spans?.[0]?.color).toBe('#ff8700');
		expect(parseAnsi(`${esc}[38;2;1;2;3mtrue`).spans?.[0]?.color).toBe('#010203');
		expect(parseAnsi(`${esc}[48;5;1mplain`)).toEqual({ text: 'plain' });
	});

	it('drops cursor, title and truncated sequences but keeps bracketed text', () => {
		expect(stripAnsi(`${esc}]0;title\u0007${esc}[2K${esc}[1Adone\r`)).toBe('done');
		expect(stripAnsi(`cut ${esc}[3`)).toBe('cut ');
		expect(stripAnsi('rate(http_requests[5m]) [2m0s]')).toBe('rate(http_requests[5m]) [2m0s]');
	});

	it('searches, exports and classifies log lines without the codes', () => {
		const store = new LogViewerStore(() => undefined);
		store.receive([{ text: `${esc}[31mERROR${esc}[0m: unavailable` }, { text: 'ready' }]);
		store.setFilter('error: un', 'error');
		const [match] = store.getSnapshot().matches;
		expect(match?.line.text).toBe('ERROR: unavailable');
		expect(match?.spans?.[0]).toEqual({ text: 'ERROR', color: 'red' });
		expect(store.exportText(false)).toBe('[ERROR] ERROR: unavailable\nready');
	});
});
