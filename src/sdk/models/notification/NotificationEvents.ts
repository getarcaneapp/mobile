import { D, DecodingError } from '../base/decoding';

export function strictEnumDecoder<T extends string>(
	cases: readonly T[],
	name: string
): (raw: unknown) => T {
	return (raw) => {
		const value = D.str(raw);
		if (!(cases as readonly string[]).includes(value)) {
			throw new DecodingError(`Cannot initialize ${name} from invalid String value ${value}`);
		}
		return value as T;
	};
}

export interface NotificationEvents {
	imageUpdate: boolean;
	containerUpdate: boolean;
	vulnerabilityFound: boolean;
	pruneReport: boolean;
	autoHeal: boolean;
	metricsAlert: boolean;
	containerOom: boolean;
	containerDied: boolean;
	containerUnhealthy: boolean;
	deploymentSuccessful: boolean;
	deploymentFailed: boolean;
}

function makeNotificationEvents(init: Partial<NotificationEvents> = {}): NotificationEvents {
	return {
		imageUpdate: init.imageUpdate ?? true,
		containerUpdate: init.containerUpdate ?? true,
		vulnerabilityFound: init.vulnerabilityFound ?? true,
		pruneReport: init.pruneReport ?? false,
		autoHeal: init.autoHeal ?? false,
		metricsAlert: init.metricsAlert ?? true,
		containerOom: init.containerOom ?? true,
		containerDied: init.containerDied ?? true,
		containerUnhealthy: init.containerUnhealthy ?? true,
		deploymentSuccessful: init.deploymentSuccessful ?? false,
		deploymentFailed: init.deploymentFailed ?? false
	};
}

export const NotificationEvents = {
	make: makeNotificationEvents,
	defaults: makeNotificationEvents(),
	allEnabled: makeNotificationEvents({
		pruneReport: true,
		autoHeal: true,
		deploymentSuccessful: true,
		deploymentFailed: true
	}),

	decode(this: void, raw: unknown): NotificationEvents {
		const o = D.object(raw, 'NotificationEvents');
		return {
			imageUpdate: D.optBoolean(o, 'image_update') ?? true,
			containerUpdate: D.optBoolean(o, 'container_update') ?? true,
			vulnerabilityFound: D.optBoolean(o, 'vulnerability_found') ?? true,
			pruneReport: D.optBoolean(o, 'prune_report') ?? false,
			autoHeal: D.optBoolean(o, 'auto_heal') ?? false,
			metricsAlert: D.optBoolean(o, 'metrics_alert') ?? true,
			containerOom: D.optBoolean(o, 'container_oom') ?? true,
			containerDied: D.optBoolean(o, 'container_died') ?? true,
			containerUnhealthy: D.optBoolean(o, 'container_unhealthy') ?? true,
			deploymentSuccessful: D.optBoolean(o, 'deployment_successful') ?? false,
			deploymentFailed: D.optBoolean(o, 'deployment_failed') ?? false
		};
	},

	encode(this: void, value: NotificationEvents): Record<string, unknown> {
		return {
			image_update: value.imageUpdate,
			container_update: value.containerUpdate,
			vulnerability_found: value.vulnerabilityFound,
			prune_report: value.pruneReport,
			auto_heal: value.autoHeal,
			metrics_alert: value.metricsAlert,
			container_oom: value.containerOom,
			container_died: value.containerDied,
			container_unhealthy: value.containerUnhealthy,
			deployment_successful: value.deploymentSuccessful,
			deployment_failed: value.deploymentFailed
		};
	}
} as const;

export type EmailTLSMode = 'none' | 'starttls' | 'ssl';

const emailTLSModeCases = ['none', 'starttls', 'ssl'] as const satisfies readonly EmailTLSMode[];

export const EmailTLSMode = {
	none: 'none',
	starttls: 'starttls',
	ssl: 'ssl',
	allCases: emailTLSModeCases,
	decode: strictEnumDecoder<EmailTLSMode>(emailTLSModeCases, 'EmailTLSMode')
} as const;

export type EmailAuthMode = 'none' | 'auto' | 'plain' | 'login' | 'crammd5';

const emailAuthModeCases = [
	'none',
	'auto',
	'plain',
	'login',
	'crammd5'
] as const satisfies readonly EmailAuthMode[];

export const EmailAuthMode = {
	none: 'none',
	auto: 'auto',
	plain: 'plain',
	login: 'login',
	crammd5: 'crammd5',
	allCases: emailAuthModeCases,
	decode: strictEnumDecoder<EmailAuthMode>(emailAuthModeCases, 'EmailAuthMode')
} as const;
