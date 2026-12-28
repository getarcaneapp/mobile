import { afterEach, describe, expect, it, vi } from 'vite-plus/test';

import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { DiagnosticsSnapshot, type DiagnosticsMessage } from '@/sdk/models/diagnostics/Diagnostics';
import type { WebSocketConnectionInfo } from '@/sdk/models/system/WebSocketMetrics';

import { createDiagnosticsStore, diagnosticsStatus, shareConnections } from '../diagnostics-store';

const connection = (id: string, clientIp = '10.0.0.1'): WebSocketConnectionInfo => ({
	id,
	kind: 'diagnostics',
	clientIp,
	startedAt: '2026-12-28T12:00:00Z'
});

function snapshotMessage(second: number, heapInuse: number): DiagnosticsMessage {
	return {
		type: 'snapshot',
		snapshot: DiagnosticsSnapshot.decode({
			timestamp: new Date(Date.UTC(2026, 11, 28, 12, 0, second)).toISOString(),
			memory: { heapInuse },
			websocket: { connections: [connection('a')] }
		})
	};
}

function fakeClient() {
	let push: ((message: DiagnosticsMessage) => void) | undefined;
	async function* snapshotStream() {
		while (true)
			yield await new Promise<DiagnosticsMessage>((resolve) => {
				push = resolve;
			});
	}
	const client = {
		withSignal: () => client,
		diagnostics: { snapshotStream }
	} as unknown as ArcaneClient;
	return {
		client,
		send: async (message: DiagnosticsMessage) => {
			await vi.waitFor(() => expect(push).toBeDefined());
			const deliver = push;
			push = undefined;
			deliver?.(message);
			await vi.waitFor(() => expect(push).toBeDefined());
		}
	};
}

const disconnects: (() => void)[] = [];

afterEach(() => {
	for (const disconnect of disconnects.splice(0)) disconnect();
});

describe('diagnostics store', () => {
	it('records history and keeps unchanged connections identical', async () => {
		const store = createDiagnosticsStore();
		const { client, send } = fakeClient();
		expect(diagnosticsStatus(store.getState())).toBe('connecting');
		disconnects.push(store.getState().connectSnapshot(client));
		await send(snapshotMessage(0, 10));
		const [first] = store.getState().snapshot?.websocket.connections ?? [];
		await send(snapshotMessage(2, 20));
		const state = store.getState();
		expect(state.history.map((sample) => sample.heapInUse)).toEqual([10, 20]);
		expect(state.snapshot?.websocket.connections[0]).toBe(first);
		expect(diagnosticsStatus(state)).toBe('live');
	});

	it('holds the last snapshot while paused', async () => {
		const store = createDiagnosticsStore();
		const { client, send } = fakeClient();
		disconnects.push(store.getState().connectSnapshot(client));
		await send(snapshotMessage(0, 10));
		store.getState().setPaused(true);
		await send(snapshotMessage(2, 20));
		expect(store.getState().history).toHaveLength(1);
		expect(store.getState().snapshot?.memory.heapInuse).toBe(10);
		expect(diagnosticsStatus(store.getState())).toBe('paused');
	});

	it('clears the previous server when the client changes', async () => {
		const store = createDiagnosticsStore();
		const { client, send } = fakeClient();
		const disconnect = store.getState().connectSnapshot(client);
		await send(snapshotMessage(0, 10));
		disconnect();
		disconnects.push(store.getState().connectSnapshot(fakeClient().client));
		expect(store.getState().snapshot).toBeUndefined();
		expect(store.getState().history).toEqual([]);
	});

	it('finishes a refresh when the next snapshot arrives', async () => {
		const store = createDiagnosticsStore();
		const { client, send } = fakeClient();
		disconnects.push(store.getState().connectSnapshot(client));
		store.getState().setPaused(true);
		const refreshed = store.getState().refresh('snapshot');
		expect(store.getState().isPaused).toBe(false);
		expect(store.getState().generation).toBe(1);
		await send(snapshotMessage(0, 10));
		await expect(refreshed).resolves.toBeUndefined();
	});

	it('replaces only the connections that changed', () => {
		const previous = [connection('a'), connection('b')];
		const next = shareConnections(previous, [connection('a'), connection('b', '10.0.0.2')]);
		expect(next[0]).toBe(previous[0]);
		expect(next[1]).not.toBe(previous[1]);
	});
});
