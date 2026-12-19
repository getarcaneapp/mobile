import { describe, expect, it, vi } from 'vite-plus/test';

import {
	adjacentLogLine,
	logLineAccessibilityText,
	LogViewerFormatting,
	LogViewerStore
} from '@/stores/log-viewer-store';

it('keeps timestamps raw until a visible row needs one for display and accessibility', () => {
	const store = new LogViewerStore(() => undefined);
	const timestamp = '2026-01-01T12:34:56.123456Z';
	const format = vi.spyOn(LogViewerFormatting, 'displayTimestamp');
	try {
		store.receive([{ timestamp, text: 'ready' }]);
		store.setFilter('ready', 'all');
		const { line, presentation } = store.getSnapshot().matches[0]!;
		expect(line.timestamp).toBe(timestamp);
		expect(store.exportText(true)).toBe(`[${timestamp}] ready`);
		expect(logLineAccessibilityText(line, presentation, undefined)).toBe('ready');
		expect(format).not.toHaveBeenCalled();
		const displayed = LogViewerFormatting.displayTimestamp(timestamp);
		expect(logLineAccessibilityText(line, presentation, displayed)).toBe(`${displayed}, ready`);
		expect(format).toHaveBeenCalledOnce();
	} finally {
		format.mockRestore();
	}
});

describe('log search', () => {
	it('combines text and service searches with parsed severity without changing exports', () => {
		const store = new LogViewerStore(() => undefined);
		store.receive([
			{ text: 'API ready' },
			{ text: '[warn] slow', service: 'api', level: 'stdout' }
		]);
		store.setFilter(' Api ', 'warning');
		store.receive([
			{ text: 'API stopped', level: 'WARN' },
			{ text: 'api', level: 'error' }
		]);
		const { matches } = store.getSnapshot();
		expect(matches.map((entry) => entry.id)).toEqual([1, 2]);
		expect(adjacentLogLine(matches, undefined, 1)).toBe(matches[0]);
		expect(adjacentLogLine(matches, matches[0], -1)).toBe(matches[1]);
		expect(adjacentLogLine(matches, matches[1], 1)).toBe(matches[0]);
		expect(store.exportText(false)).toContain('API ready');
		store.setFilter('', 'all');
		expect(store.getSnapshot().matches).toBe(store.getSnapshot().lines);
	});

	it('recognizes unstructured and JSON levels without overriding explicit severity', () => {
		const store = new LogViewerStore(() => undefined);
		store.receive([
			{ text: 'ERROR: unavailable' },
			{ level: 'stderr', text: '{"level":"fatal"}' },
			{ level: 'info', text: 'ERROR handling enabled' }
		]);
		store.setFilter('', 'error');
		expect(store.getSnapshot().matches.map((entry) => entry.id)).toEqual([0, 1]);
	});

	it('keeps an inspected line readable through eviction but clears it with the logs', () => {
		const store = new LogViewerStore(() => undefined);
		store.setFilter('needle', 'all');
		store.receive([{ text: 'needle' }]);
		const selected = store.getSnapshot().matches[0];
		store.inspect(selected);
		store.receive(
			Array.from({ length: LogViewerStore.maximumRetainedLines }, () => ({ text: 'other' }))
		);
		const { matches, inspected, isFollowing, newLinesWhilePaused } = store.getSnapshot();
		expect(matches).toEqual([]);
		expect(inspected?.line.text).toBe('needle');
		expect(isFollowing).toBe(false);
		expect(newLinesWhilePaused).toBe(LogViewerStore.maximumRetainedLines);
		expect(adjacentLogLine(matches, inspected, 1)).toBeUndefined();
		store.clear();
		expect(store.getSnapshot().inspected).toBeUndefined();
		expect(store.getSnapshot().newLinesWhilePaused).toBe(0);
	});
});
