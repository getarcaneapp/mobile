import { create } from 'zustand';

const progress = {
	start: 'Starting…',
	stop: 'Stopping…',
	restart: 'Restarting…',
	pause: 'Pausing…',
	unpause: 'Resuming…',
	kill: 'Killing…'
};

export type ContainerLifecycleAction = keyof typeof progress;

const usePending = create<ReadonlyMap<string, string>>(() => new Map());

export function containerActionKey(session: string, environmentID: string, id: string) {
	return JSON.stringify([session, environmentID, id]);
}

export function useContainerProgress(key: string) {
	return usePending((pending) => pending.get(key));
}

export async function trackContainerAction(
	key: string,
	action: ContainerLifecycleAction,
	run: () => Promise<unknown>
) {
	if (usePending.getState().has(key)) return false;
	usePending.setState(new Map(usePending.getState()).set(key, progress[action]), true);
	try {
		await run();
		return true;
	} finally {
		const pending = new Map(usePending.getState());
		pending.delete(key);
		usePending.setState(pending, true);
	}
}
