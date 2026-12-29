import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useStore } from 'zustand';

import { createRoutePayloads } from '@/core/route-payloads';
import { useClientManager } from '@/stores/client-manager';
import type { ChartPoint } from '@/ui/charts/chart-math';

import { useSettingsNavigation } from '../shared/settings-routes';
import {
	diagnosticsSection,
	type DiagnosticsSection,
	type LogLevelFilter
} from './diagnostics-model';
import {
	createDiagnosticsStore,
	type DiagnosticsChannel,
	type DiagnosticsState,
	type DiagnosticsStore
} from './diagnostics-store';

const diagnosticsPayloads = createRoutePayloads<DiagnosticsStore>('diagnostics');

const sectionChannel: Record<DiagnosticsSection, DiagnosticsChannel> = {
	memory: 'snapshot',
	connections: 'snapshot',
	logs: 'logs'
};

export function useDiagnosticsValue<T>(
	store: DiagnosticsStore,
	selector: (state: DiagnosticsState) => T
): T {
	return useStore(store, selector);
}

export function useMemoryPoints(store: DiagnosticsStore): ChartPoint[] {
	const history = useStore(store, (s) => s.history);
	return history.map((sample) => ({ timestamp: sample.at, value: sample.heapInUse }));
}

function useSnapshotStream(store: DiagnosticsStore, isEnabled: boolean) {
	const client = useClientManager((s) => s.client);
	const generation = useStore(store, (s) => s.generation);
	useEffect(() => {
		if (!client || !isEnabled) return;
		void generation;
		return store.getState().connectSnapshot(client);
	}, [client, store, isEnabled, generation]);
}

export function useDiagnosticsOverview() {
	const [store] = useState(createDiagnosticsStore);
	const { push } = useSettingsNavigation();
	useSnapshotStream(store, true);
	return {
		store,
		refresh: () => store.getState().refresh('snapshot'),
		open: (section: DiagnosticsSection) =>
			push(`settings/diagnostics/${section}`, { store: diagnosticsPayloads.put(store) })
	};
}

export type DiagnosticsOverviewModel = ReturnType<typeof useDiagnosticsOverview>;

export function useDiagnosticsSection() {
	const params = useLocalSearchParams<{ section?: string; store?: string }>();
	const section = diagnosticsSection(params.section);
	const shared = diagnosticsPayloads.usePayload(params.store);
	const [ownStore] = useState(createDiagnosticsStore);
	const store = shared ?? ownStore;
	const client = useClientManager((s) => s.client);
	const generation = useStore(store, (s) => s.generation);
	const [searchText, setSearchText] = useState('');
	const [logLevel, setLogLevel] = useState<LogLevelFilter>('all');
	const channel = sectionChannel[section];

	useSnapshotStream(store, shared === undefined);

	useEffect(() => {
		if (!client || channel !== 'logs') return;
		void generation;
		return store.getState().connectLogs(client);
	}, [client, store, channel, generation]);

	return {
		store,
		section,
		showsPause: channel === 'snapshot',
		refresh: () => store.getState().refresh(channel),
		searchText,
		setSearchText,
		logLevel,
		setLogLevel,
		clearLogs: () => store.getState().clearLogs()
	};
}

export type DiagnosticsSectionModel = ReturnType<typeof useDiagnosticsSection>;
