import * as Clipboard from 'expo-clipboard';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { boundedContainerLogs } from '@/core/networking/bounded-streams';
import { useStoredBool } from '@/core/storage';
import type { EnvironmentID } from '@/sdk/client/environment';
import { useClientManager } from '@/stores/client-manager';
import {
	LogViewerFormatting,
	LogViewerPreferences,
	LogViewerStore,
	type LogStreamFactory
} from '@/stores/log-viewer-store';
import { ListUX } from '@/ui/components/paginated-list.types';
import { showToast, Toasts } from '@/ui/toast';

import { useDebounced } from './hooks';

import { routePayloads } from './container-routes';
import { withoutReplayedLines } from './log-replay';
import { shareTextFile } from './share-file';
import { pluralCount } from '@/core/plural';

const replayedTail = 100;

export function containerLogStore(environmentID: EnvironmentID, containerID: string) {
	const makeStream: LogStreamFactory = (signal) => {
		const client = useClientManager.getState().client;
		return client
			? boundedContainerLogs(
					client,
					{ envID: environmentID, id: containerID, timestamps: true },
					signal
				)
			: undefined;
	};
	return new LogViewerStore(withoutReplayedLines(makeStream, replayedTail));
}

export function usePausesLogsInBackground(store: LogViewerStore) {
	useEffect(() => {
		let paused = false;
		const subscription = AppState.addEventListener('change', (state) => {
			if (state === 'background' && store.isRunning) {
				paused = true;
				store.stop();
			} else if (state === 'active' && paused) {
				paused = false;
				store.start();
			}
		});
		return () => subscription.remove();
	}, [store]);
}

export function useLogStore(make: () => LogViewerStore, storeToken?: string) {
	const [store] = useState(() => routePayloads.get<LogViewerStore>(storeToken) ?? make());
	useEffect(() => () => routePayloads.delete(storeToken), [storeToken]);
	return store;
}

const exportStamp = (date: Date) => {
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
};

export function useLogViewer(
	store: LogViewerStore,
	title: string,
	lifecycle: 'owner' | 'borrowed'
) {
	const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
	const [showTimestamps, setShowTimestamps] = useStoredBool(
		LogViewerPreferences.showTimestampsKey,
		LogViewerPreferences.showsTimestampsByDefault
	);
	const [wrapLines, setWrapLines] = useStoredBool(
		LogViewerPreferences.wrapLinesKey,
		LogViewerPreferences.wrapsLinesByDefault
	);

	useEffect(() => {
		store.start();
		if (lifecycle === 'owner') return () => store.stop();
	}, [store, lifecycle]);

	const copyLogs = async () => {
		const text = store.exportText(showTimestamps);
		if (text === '') return;
		await Clipboard.setStringAsync(text);
		showToast(Toasts.copied());
	};

	const shareLogs = async () => {
		const text = store.exportText(showTimestamps);
		if (text === '') return;
		try {
			await shareTextFile(
				`${LogViewerFormatting.sanitizedFilename(title)}-${exportStamp(new Date())}.log`,
				text
			);
		} catch {
			showToast(Toasts.error("Couldn't export logs"));
		}
	};

	const copyLine = async (text: string) => {
		await Clipboard.setStringAsync(text);
		showToast(Toasts.copied());
	};

	return {
		store,
		snapshot,
		showTimestamps,
		setShowTimestamps,
		wrapLines,
		setWrapLines,
		copyLogs: () => void copyLogs(),
		shareLogs: () => void shareLogs(),
		copyLine: (text: string) => void copyLine(text),
		statusLabel: logStatusLabel(snapshot.connectionState.kind, snapshot.isFollowing),
		countLabel: pluralCount(snapshot.lines.length, 'line')
	};
}

export type LogViewerModel = ReturnType<typeof useLogViewer>;

export function useLogSearchText(store: LogViewerStore) {
	const [text, setText] = useState(() => store.getSnapshot().query);
	const debounced = useDebounced(text, ListUX.searchDebounce);
	useEffect(() => {
		store.setFilter(debounced, store.getSnapshot().severity);
	}, [store, debounced]);
	return [text, setText] as const;
}

export type LogSearchBarProps = {
	model: LogViewerModel;
	position?: string;
	onPrevious: () => void;
	onNext: () => void;
	onCopy?: () => void;
	onClose: () => void;
};

export function logStatusLabel(kind: string, isFollowing: boolean) {
	switch (kind) {
		case 'idle':
			return 'Disconnected';
		case 'connecting':
			return 'Connecting';
		case 'live':
			return isFollowing ? 'Live' : 'Paused';
		case 'ended':
			return 'Stream ended';
		default:
			return 'Connection failed';
	}
}
