import { create } from 'zustand';

import { friendlyErrorMessage, isCancellation } from '@/core/errors';
import { environmentSources } from '@/core/networking/environment-sources';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { isArcaneError } from '@/sdk/errors/ArcaneError';
import {
	DashboardStreamEvent,
	type DashboardSnapshot,
	type DashboardStreamErrorCode
} from '@/sdk/models/dashboard';
import type { Environment } from '@/sdk/models/environment/EnvironmentModel';

import {
	applyError,
	applySnapshot,
	clearAllStreamErrors,
	emptyAttention,
	invalidateSnapshots,
	nextReconnect,
	reconcileStates,
	resolvedAggregate,
	resolvedAttention,
	sameAggregate,
	sameAttention,
	StreamBackoff,
	type AggregateCounts,
	type AttentionSummary,
	type DashboardEnvironmentState,
	type DashboardStates
} from './dashboard-stream-logic';
import {
	changedDashboardEnvironments,
	dashboardChangeRefreshDelayMs,
	dashboardPeriodicRefreshMs
} from './dashboard-refresh-triggers';
import { useResourceMutationStore } from './resource-mutation-store';

type DashboardStreamState = {
	statesByEnvironmentID: DashboardStates;
	connected: boolean;
	streamFailed: boolean;
	streamUnsupported: boolean;
	offline: boolean;
	lastUpdatedAt: number | undefined;
	aggregate: AggregateCounts | undefined;
	attention: AttentionSummary;

	isStreaming: () => boolean;
	state: (environmentID: string) => DashboardEnvironmentState | undefined;
	configure: (client: ArcaneClient | undefined) => void;
	start: () => void;
	stop: () => void;
	retry: () => void;
	reconnect: () => void;
	reconcile: (environments: Environment[]) => void;
	refresh: (environmentIDs?: string[]) => Promise<void>;
};

const sleep = (seconds: number, signal: AbortSignal) =>
	new Promise<void>((resolve) => {
		const timer = setTimeout(resolve, seconds * 1000);
		signal.addEventListener(
			'abort',
			() => {
				clearTimeout(timer);
				resolve();
			},
			{ once: true }
		);
	});

export const useDashboardStreamStore = create<DashboardStreamState>((set, get) => {
	let client: ArcaneClient | undefined;
	let clientIdentity: object | undefined;
	let streamTask: AbortController | undefined;
	let shouldRun = false;
	let generation = 0;
	let changeDriven = false;

	const commit = (states: DashboardStates, updatedAt?: number) => {
		const aggregate = resolvedAggregate(states);
		const attention = resolvedAttention(states);
		const current = get();
		set({
			statesByEnvironmentID: states,
			...(sameAggregate(aggregate, current.aggregate) ? {} : { aggregate }),
			...(sameAttention(attention, current.attention) ? {} : { attention }),
			...(updatedAt !== undefined ? { lastUpdatedAt: updatedAt } : {})
		});
	};

	const markOnline = () => {
		const current = get();
		if (current.offline || (changeDriven && current.streamFailed)) {
			set({ offline: false, ...(changeDriven ? { streamFailed: false } : {}) });
		}
	};

	const refreshEnvironment = async (environmentID: string, forGeneration: number) => {
		if (!client) return;
		try {
			const snapshot: DashboardSnapshot = await client.dashboard.snapshot({ envID: environmentID });
			if (forGeneration !== generation || !get().statesByEnvironmentID[environmentID]) return;
			markOnline();
			commit(applySnapshot(get().statesByEnvironmentID, environmentID, snapshot), Date.now());
		} catch (error) {
			if (forGeneration !== generation || !get().statesByEnvironmentID[environmentID]) return;
			if (isCancellation(error)) return;
			if (isArcaneError(error, 'transport')) set({ offline: true });
			commit(
				applyError(
					get().statesByEnvironmentID,
					environmentID,
					friendlyErrorMessage(error),
					undefined
				)
			);
		}
	};

	const refreshEnvironments = async (environmentIDs: string[], forGeneration: number) => {
		if (!client) return;
		try {
			const { snapshots, failures } = await client.dashboard.snapshots({ envIDs: environmentIDs });
			if (forGeneration !== generation) return;
			let states = get().statesByEnvironmentID;
			let updated = false;
			for (const environmentID of environmentIDs) {
				const snapshot = snapshots.get(environmentID);
				if (snapshot) {
					const next = applySnapshot(states, environmentID, snapshot);
					if (next !== states) updated = true;
					states = next;
				} else {
					states = applyError(states, environmentID, failures.get(environmentID), undefined);
				}
			}
			if (updated) markOnline();
			commit(states, updated ? Date.now() : undefined);
		} catch (error) {
			if (forGeneration !== generation || isCancellation(error)) return;
			if (isArcaneError(error, 'transport')) set({ offline: true });
			const message = friendlyErrorMessage(error);
			let states = get().statesByEnvironmentID;
			for (const environmentID of environmentIDs)
				states = applyError(states, environmentID, message, undefined);
			commit(states);
		}
	};

	const apply = (event: DashboardStreamEvent) => {
		const environmentID = DashboardStreamEvent.resolvedEnvironmentID(event);
		switch (event.type) {
			case 'snapshot':
				if (event.snapshot) {
					const currentStates = get().statesByEnvironmentID;
					const nextStates = applySnapshot(currentStates, environmentID, event.snapshot);
					if (nextStates !== currentStates) markOnline();
					commit(nextStates, nextStates !== currentStates ? Date.now() : undefined);
				}
				break;
			case 'error':
				commit(
					applyError(
						get().statesByEnvironmentID,
						environmentID,
						event.error,
						event.errorCode as DashboardStreamErrorCode | undefined
					)
				);
				break;
			default:
				break;
		}
	};

	const runChangeDrivenRefresh = async (forGeneration: number, signal: AbortSignal) => {
		changeDriven = true;
		set({ connected: false, streamFailed: false });
		const pending = new Set<string>();
		let timer: ReturnType<typeof setTimeout> | undefined;
		const flush = () => {
			timer = undefined;
			if (forGeneration !== generation || signal.aborted || pending.size === 0) return;
			const ids = [...pending];
			pending.clear();
			void get().refresh(ids);
		};
		const unsubscribe = useResourceMutationStore.subscribe((state, previous) => {
			const changed = changedDashboardEnvironments(
				previous.versions,
				state.versions,
				Object.keys(get().statesByEnvironmentID)
			);
			if (changed.length === 0) return;
			for (const id of changed) pending.add(id);
			if (timer === undefined) timer = setTimeout(flush, dashboardChangeRefreshDelayMs);
		});
		await get().refresh();
		while (!signal.aborted && forGeneration === generation) {
			await sleep(dashboardPeriodicRefreshMs / 1000, signal);
			if (signal.aborted || forGeneration !== generation) break;
			await get().refresh();
		}
		unsubscribe();
		if (timer !== undefined) clearTimeout(timer);
		if (forGeneration === generation) changeDriven = false;
	};

	const runStreamLoop = async (
		streamClient: ArcaneClient,
		forGeneration: number,
		controller: AbortController
	) => {
		const signal = controller.signal;
		const scoped = streamClient.withSignal(signal);
		let attempt = 0;
		try {
			const apiGeneration = await streamClient.apiGeneration().catch(() => undefined);
			if (forGeneration !== generation || signal.aborted) return;
			if (apiGeneration === 'v3') {
				await runChangeDrivenRefresh(forGeneration, signal);
				return;
			}
			while (!signal.aborted && forGeneration === generation) {
				commit(invalidateSnapshots(get().statesByEnvironmentID));
				const connectedAt = Date.now();
				let receivedFirstEvent = false;
				try {
					for await (const event of scoped.dashboard.stream()) {
						if (forGeneration !== generation || signal.aborted) return;
						if (!receivedFirstEvent) {
							receivedFirstEvent = true;
							set({ connected: true, streamFailed: false, offline: false });
							commit(clearAllStreamErrors(get().statesByEnvironmentID));
						}
						apply(event);
					}
				} catch (error) {
					if (isArcaneError(error, 'notFound')) {
						set({ streamUnsupported: true, connected: false, offline: false });
						await get().refresh();
						return;
					}
					if (isCancellation(error) || signal.aborted) return;
					if (isArcaneError(error, 'transport')) set({ offline: true });
				}

				set({ connected: false });
				commit(invalidateSnapshots(get().statesByEnvironmentID));
				if (forGeneration !== generation || signal.aborted) return;

				if (
					receivedFirstEvent &&
					Date.now() - connectedAt >= StreamBackoff.stableConnectionSeconds * 1000
				) {
					attempt = 0;
				}
				const next = nextReconnect(attempt);
				attempt = next.attempt;
				if (next.exhausted) set({ streamFailed: true });
				await sleep(next.delay, signal);
			}
		} finally {
			if (forGeneration === generation && streamTask === controller) {
				streamTask = undefined;
				set({ connected: false });
			}
		}
	};

	return {
		statesByEnvironmentID: {},
		connected: false,
		streamFailed: false,
		streamUnsupported: false,
		offline: false,
		lastUpdatedAt: undefined,
		aggregate: undefined,
		attention: emptyAttention,

		isStreaming: () => streamTask !== undefined && !changeDriven,

		state: (environmentID) => get().statesByEnvironmentID[environmentID],

		configure: (next) => {
			const identity = next?.transport;
			if (identity === clientIdentity) return;
			get().stop();
			clientIdentity = identity;
			client = next;
			set({
				statesByEnvironmentID: {},
				aggregate: undefined,
				attention: emptyAttention,
				streamUnsupported: false,
				streamFailed: false,
				offline: false,
				lastUpdatedAt: undefined
			});
		},

		start: () => {
			shouldRun = true;
			if (!client || get().streamUnsupported || streamTask) return;
			if (client.currentAPIGeneration() !== 'v3')
				commit(invalidateSnapshots(get().statesByEnvironmentID));
			generation += 1;
			const controller = new AbortController();
			streamTask = controller;
			void runStreamLoop(client, generation, controller);
		},

		stop: () => {
			shouldRun = false;
			generation += 1;
			changeDriven = false;
			streamTask?.abort();
			streamTask = undefined;
			set({ connected: false, streamFailed: false, offline: false });
		},

		retry: () => {
			if (!shouldRun) return;
			get().stop();
			commit(clearAllStreamErrors(get().statesByEnvironmentID));
			get().start();
		},

		reconnect: () => get().retry(),

		reconcile: (environments) => {
			const { states, added } = reconcileStates(get().statesByEnvironmentID, environments);
			commit(states);
			if (streamTask && (get().connected || changeDriven)) {
				const forGeneration = generation;
				for (const id of added) void refreshEnvironment(id, forGeneration);
			}
		},

		refresh: async (environmentIDs) => {
			const forGeneration = generation;
			const states = get().statesByEnvironmentID;
			const ids = environmentIDs?.filter((id) => states[id] !== undefined) ?? Object.keys(states);
			const sources = await environmentSources(
				client,
				ids.map((id) => ({ id }))
			);
			await Promise.all(
				sources.map((source) =>
					source.environments.length === 1
						? refreshEnvironment(source.key, forGeneration)
						: refreshEnvironments(
								source.environments.map((environment) => environment.id),
								forGeneration
							)
				)
			);
		}
	};
});

export function useDashboardEnvironmentState(
	environmentID: string
): DashboardEnvironmentState | undefined {
	return useDashboardStreamStore((s) => s.statesByEnvironmentID[environmentID]);
}
