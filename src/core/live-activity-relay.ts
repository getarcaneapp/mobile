import type {
	PushAuthorizationStatus,
	PushCredentials
} from '@/stores/push-notification-coordinator';
import type { LiveActivityToken } from '../../modules/arcane-widget-bridge';
import { consistsOf, isAsciiAlphanumeric } from './text';

const isActivityID = (value: string) =>
	value.length <= 128 &&
	consistsOf(value, (character) => isAsciiAlphanumeric(character) || '_.:-'.includes(character));

export type LiveActivityIssue = 'registration' | 'cleanup' | undefined;

export type LiveActivityRegistrations = Record<
	string,
	'waiting' | 'registering' | 'registered' | 'failed'
>;

type Relay = {
	setRegistrations: (registrations: LiveActivityRegistrations) => void;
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
	let observedAt = 0;
	let retryRegistration: ((recipientId: string) => void) | undefined;
	let activeBindings: PushCredentials['bindings'] | undefined;

	function stop() {
		generation++;
		retryRegistration = undefined;
		unsubscribe?.();
		unsubscribe = undefined;
		activeBindings = undefined;
	}

	function sync(
		creds: PushCredentials | undefined,
		authorization: PushAuthorizationStatus,
		enabled: boolean
	) {
		const bindings = Object.values(creds?.bindings ?? {});
		const authorized = authorization === 'authorized' || authorization === 'provisional';
		const active = authorized && enabled && bindings.length > 0;
		if (active && activeBindings === creds?.bindings && Date.now() - observedAt < 60_000) return;
		stop();
		const current = generation;
		let registrations: LiveActivityRegistrations = {};
		if (active) {
			for (const binding of bindings) registrations[binding.recipientId] = 'waiting';
		}
		relay.setRegistrations(registrations);
		const report = (recipientId: string, status: LiveActivityRegistrations[string]) => {
			if (current !== generation || registrations[recipientId] === status) return;
			registrations = { ...registrations, [recipientId]: status };
			relay.setRegistrations(registrations);
		};
		relay.setIssue(undefined);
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
			if (event?.kind === 'start') report(recipientId, 'registering');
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
					if (event.kind === 'start' && sent.get(key) === event.pushToken)
						report(recipientId, 'registered');
				} catch {
					if (sent.get(key) !== event?.pushToken) return;
					sent.delete(key);
					if (current === generation) {
						activeBindings = undefined;
						if (event?.kind === 'start') report(recipientId, 'failed');
						else relay.setIssue(event ? 'registration' : 'cleanup');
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
		observedAt = Date.now();
		const onToken = (event: LiveActivityToken) => {
			if (current !== generation) return;
			if (event.kind === 'start' && !event.pushToken) return;
			if (event.kind === 'activity' && !isActivityID(event.activityId)) return;
			for (const binding of bindings) {
				if (event.kind === 'start' || event.channelId === binding.channelId)
					write(binding.recipientId, event);
			}
		};
		unsubscribe = relay.listen(onToken);
		retryRegistration = (recipientId) => {
			if (
				!bindings.some((binding) => binding.recipientId === recipientId) ||
				registrations[recipientId] === 'registering'
			)
				return;
			sent.delete(`${recipientId}/`);
			report(recipientId, 'waiting');
			unsubscribe?.();
			unsubscribe = relay.listen(onToken);
		};
	}

	return { sync, stop, retry: (recipientId: string) => retryRegistration?.(recipientId) };
}
