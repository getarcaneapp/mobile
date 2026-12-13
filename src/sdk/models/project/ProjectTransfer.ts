import { D } from '../base/decoding';

export type ProjectTransferMode = 'copy' | 'move';

export type ProjectTransferSeverity = 'error' | 'warning' | (string & {});

export type ProjectTransferResourceKind = 'volume' | 'network';

export interface ProjectTransferRequest {
	targetEnvironmentId: string;
	mode: ProjectTransferMode;
	name: string;
	includeVolumes: boolean;
	start: boolean;
}

export interface ProjectTransferCheck {
	code: string;
	severity: ProjectTransferSeverity;
	message: string;
	resource?: string;
}

export interface ProjectTransferVolume {
	key: string;
	sourceName: string;
	targetName: string;
}

export interface ProjectTransferPreflight {
	projectName: string;
	volumes: ProjectTransferVolume[];
	checks: ProjectTransferCheck[];
	sourceRunning: boolean;
	allowed: boolean;
}

export interface ProjectTransferResource {
	targetEnvironmentId: string;
	kind: ProjectTransferResourceKind;
	name: string;
}

export interface ProjectTransferStarted {
	activityID: string;
}

export const ProjectTransferCheck = {
	decode(this: void, raw: unknown): ProjectTransferCheck {
		const o = D.object(raw, 'ProjectTransferCheck');
		return {
			code: D.optString(o, 'code') ?? '',
			severity: D.optString(o, 'severity') ?? 'warning',
			message: D.optString(o, 'message') ?? '',
			resource: D.optString(o, 'resource')
		};
	}
} as const;

export const ProjectTransferVolume = {
	decode(this: void, raw: unknown): ProjectTransferVolume {
		const o = D.object(raw, 'ProjectTransferVolume');
		return {
			key: D.optString(o, 'key') ?? '',
			sourceName: D.optString(o, 'sourceName') ?? '',
			targetName: D.optString(o, 'targetName') ?? ''
		};
	}
} as const;

export const ProjectTransferPreflight = {
	decode(this: void, raw: unknown): ProjectTransferPreflight {
		const o = D.object(raw, 'ProjectTransferPreflight');
		return {
			projectName: D.optString(o, 'projectName') ?? '',
			volumes: D.optArray(o, 'volumes', ProjectTransferVolume.decode) ?? [],
			checks: D.optArray(o, 'checks', ProjectTransferCheck.decode) ?? [],
			sourceRunning: D.optBoolean(o, 'sourceRunning') ?? false,
			allowed: D.optBoolean(o, 'allowed') ?? false
		};
	}
} as const;

export const ProjectTransferStarted = {
	decode(this: void, raw: unknown): ProjectTransferStarted {
		const o = D.object(raw, 'ProjectTransferStarted');
		return { activityID: D.optString(o, 'activityId') ?? '' };
	}
} as const;
