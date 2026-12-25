import { describe, expect, it } from 'vite-plus/test';

import type { LogLine } from '@/sdk/types/streaming/LogLine';

import { withoutReplayedLines } from '../log-replay';

const line = (second: number, text: string): LogLine => ({
	text,
	timestamp: `2026-01-01T00:00:${String(second).padStart(2, '0')}Z`
});

function replaying(connections: LogLine[][], tail = 100) {
	let connection = 0;
	const makeStream = withoutReplayedLines(() => {
		const lines = connections[connection++] ?? [];
		return {
			async *[Symbol.asyncIterator]() {
				yield* lines;
			}
		};
	}, tail);
	return async () => {
		const texts: string[] = [];
		const stream = makeStream(new AbortController().signal);
		if (stream) for await (const received of stream) texts.push(received.text);
		return texts;
	};
}

describe('withoutReplayedLines', () => {
	it('drops the tail a new connection sends again', async () => {
		const read = replaying([
			[line(1, 'a'), line(2, 'b')],
			[line(1, 'a'), line(2, 'b'), line(3, 'c')],
			[line(2, 'b'), line(3, 'c'), line(4, 'd')]
		]);
		expect(await read()).toEqual(['a', 'b']);
		expect(await read()).toEqual(['c']);
		expect(await read()).toEqual(['d']);
	});

	it('keeps identical lines that were logged more than once', async () => {
		const read = replaying([
			[line(1, 'tick'), line(1, 'tick')],
			[line(1, 'tick'), line(1, 'tick'), line(1, 'tick'), line(2, 'tick')]
		]);
		expect(await read()).toEqual(['tick', 'tick']);
		expect(await read()).toEqual(['tick', 'tick']);
	});

	it('remembers only the requested tail and passes lines without a timestamp', async () => {
		const read = replaying(
			[
				[line(1, 'a'), line(2, 'b'), { text: 'plain' }],
				[line(1, 'a'), line(2, 'b'), { text: 'plain' }]
			],
			1
		);
		await read();
		expect(await read()).toEqual(['a', 'plain']);
	});

	it('reports an unavailable stream', () => {
		expect(withoutReplayedLines(() => undefined, 1)(new AbortController().signal)).toBeUndefined();
	});
});
