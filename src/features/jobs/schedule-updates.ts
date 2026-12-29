import type { EnvironmentID } from '@/sdk/client/environment';

export type SavedSchedules = Readonly<Record<string, string>>;

type Listener = (environmentID: EnvironmentID, schedules: SavedSchedules) => void;

const listeners = new Set<Listener>();

export function subscribeToSchedules(listener: Listener): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function publishSchedules(environmentID: EnvironmentID, schedules: SavedSchedules) {
	for (const listener of listeners) listener(environmentID, schedules);
}
