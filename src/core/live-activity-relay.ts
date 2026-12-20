import type { ActivityToastScope } from '@/features/settings/app/activity-toast-scope';
import type {
	PushAuthorizationStatus,
	PushCredentials
} from '@/stores/push-notification-coordinator';
import type { LiveActivityToken } from '../../modules/arcane-widget-bridge';

export type LiveActivityIssue = 'disabled' | 'registration' | 'cleanup' | undefined;

type Relay = {
	listen: (listener: (event: LiveActivityToken) => void) => () => void;
	endUnpairedActivities: (channelIds: string[]) => Promise<void>;
	request: (
		credentials: PushCredentials,
		method: string,
		path: string,
		body: Record<string, string | boolean>
	) => Promise<void>;
	storage: {
		bool: (key: string) => boolean | undefined;
		set: (key: string, value: boolean) => void;
		remove: (key: string) => void;
	};
	setIssue: (issue: LiveActivityIssue) => void;
};

export function createLiveActivityRelay(relay: Relay) {
	const writes = new Map<string, Promise<void>>();
	let unsubscribe: (() => void) | undefined;
	let generation = 0;
	let activeBindings: PushCredentials['bindings'] | undefined;

	function stop() {
		generation++;
		unsubscribe?.();
		unsubscribe = undefined;
		activeBindings = undefined;
	}

	function sync(
		creds: PushCredentials | undefined,
		scope: ActivityToastScope,
		authorization: PushAuthorizationStatus,
		enabled: boolean
	) {
		const bindings = Object.values(creds?.bindings ?? {});
		const optedIn =
			scope === 'all' && (authorization === 'authorized' || authorization === 'provisional');
		const active = optedIn && enabled && bindings.length > 0;
		if (active && activeBindings === creds?.bindings) return;
		stop();
		const current = generation;
		relay.setIssue(optedIn && !enabled ? 'disabled' : undefined);
		void relay
			.endUnpairedActivities(active ? bindings.map((b) => b.channelId) : [])
			.catch(() => {});
		if (!creds) return;
		const path = `/v1/installations/${creds.installationId}/live-activity-tokens`;
		const sent = new Map<string, string>();

		const write = (recipientId: string, event?: LiveActivityToken) => {
			const marker = `arcane.liveActivities.${recipientId}`;
			const activityId = event?.kind === 'activity' ? event.activityId : undefined;
			const key = `${recipientId}/${activityId ?? ''}`;
			if (event?.pushToken && sent.get(key) === event.pushToken) return;
			if (event?.pushToken) sent.set(key, event.pushToken);
			else sent.delete(key);
			const pending = (writes.get(recipientId) ?? Promise.resolve()).then(async () => {
				if (current !== generation) return;
				try {
					if (!event) {
						if (!relay.storage.bool(marker)) return;
						await relay.request(creds, 'DELETE', path, { recipientId, all: true });
						relay.storage.remove(marker);
						return;
					}
					const body: Record<string, string> = { recipientId };
					if (activityId) body.activityId = activityId;
					if (event.pushToken) {
						relay.storage.set(marker, true);
						body.pushToken = event.pushToken;
					}
					await relay.request(creds, event.pushToken ? 'PUT' : 'DELETE', path, body);
				} catch {
					sent.delete(key);
					if (current === generation) {
						activeBindings = undefined;
						relay.setIssue(event ? 'registration' : 'cleanup');
					}
				}
			});
			writes.set(recipientId, pending);
			void pending.then(() => {
				if (writes.get(recipientId) === pending) writes.delete(recipientId);
			});
		};

		if (!active) {
			for (const binding of bindings) write(binding.recipientId);
			return;
		}
		activeBindings = creds.bindings;
		unsubscribe = relay.listen((event) => {
			if (current !== generation) return;
			if (event.kind === 'activity' && !/^[A-Za-z0-9_.:-]{1,128}$/.test(event.activityId)) return;
			for (const binding of bindings) {
				if (event.kind === 'start' || event.channelId === binding.channelId)
					write(binding.recipientId, event);
			}
		});
	}

	return { sync, stop };
}
