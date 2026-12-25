import type { LogLine } from '@/sdk/types/streaming/LogLine';
import type { LogStreamFactory } from '@/stores/log-viewer-store';

const lineKey = (line: LogLine) =>
	line.timestamp === undefined
		? undefined
		: `${line.timestamp}\0${line.service ?? ''}\0${line.text}`;

export function withoutReplayedLines(makeStream: LogStreamFactory, tail: number): LogStreamFactory {
	const recent: string[] = [];
	return (signal) => {
		const stream = makeStream(signal);
		if (!stream) return undefined;
		const replayed = new Map<string, number>();
		for (const key of recent) replayed.set(key, (replayed.get(key) ?? 0) + 1);
		return {
			async *[Symbol.asyncIterator]() {
				for await (const line of stream) {
					const key = lineKey(line);
					const pending = key === undefined ? 0 : (replayed.get(key) ?? 0);
					if (key !== undefined && pending > 0) {
						replayed.set(key, pending - 1);
						continue;
					}
					if (key !== undefined) {
						recent.push(key);
						if (recent.length > tail) recent.shift();
					}
					yield line;
				}
			}
		};
	};
}
