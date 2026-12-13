import type { JSONValue } from '../../types/json';
import type { ISODateString } from '../base/date';
import { D } from '../base/decoding';

export interface UpdaterOptions {
	type?: string;
	resourceIds?: string[];
	forceUpdate?: boolean;
	dryRun?: boolean;
}

export interface UpdaterResourceResult {
	resourceId: string;
	resourceName?: string;
	resourceType: string;
	status: string;
	updateAvailable?: boolean;
	updateApplied?: boolean;
	oldImages?: Record<string, string>;
	newImages?: Record<string, string>;
	error?: string;
	details?: Record<string, JSONValue>;
}

export interface UpdaterResult {
	success?: boolean;
	checked: number;
	updated: number;
	skipped: number;
	failed: number;
	startTime?: string;
	endTime?: string;
	duration: string;
	items: UpdaterResourceResult[];
	activityID?: string;
}

export const UpdaterResult = {
	make(this: void, args: Partial<UpdaterResult> = {}): UpdaterResult {
		return {
			...args,
			checked: args.checked ?? 0,
			updated: args.updated ?? 0,
			skipped: args.skipped ?? 0,
			failed: args.failed ?? 0,
			duration: args.duration ?? '',
			items: args.items ?? []
		};
	},

	decode(this: void, raw: unknown): UpdaterResult {
		const o = D.object(raw, 'UpdaterResult');
		return {
			success: D.optBoolean(o, 'success'),
			checked: D.int(o, 'checked'),
			updated: D.int(o, 'updated'),
			skipped: D.int(o, 'skipped'),
			failed: D.int(o, 'failed'),
			startTime: D.optString(o, 'startTime'),
			endTime: D.optString(o, 'endTime'),
			duration: D.string(o, 'duration'),
			items: D.array(o, 'items', D.cast<UpdaterResourceResult>),
			activityID: D.optString(o, 'activityId')
		};
	},

	encode(this: void, value: UpdaterResult): Record<string, unknown> {
		const { activityID, ...rest } = value;
		return { ...rest, activityId: activityID };
	}
} as const;

export interface UpdaterStatus {
	updatingContainers: number;
	updatingProjects: number;
	containerIds: string[];
	projectIds: string[];
}

export const UpdaterStatus = {
	make(args: Partial<UpdaterStatus> = {}): UpdaterStatus {
		return {
			updatingContainers: args.updatingContainers ?? 0,
			updatingProjects: args.updatingProjects ?? 0,
			containerIds: args.containerIds ?? [],
			projectIds: args.projectIds ?? []
		};
	}
} as const;

export type AutoUpdateRecordStatus =
	| 'checked'
	| 'updated'
	| 'restarted'
	| 'skipped'
	| 'failed'
	| 'blocked'
	| 'up_to_date'
	| 'update_available'
	| (string & {});

export const AutoUpdateRecordStatus = {
	checked: 'checked',
	updated: 'updated',
	restarted: 'restarted',
	skipped: 'skipped',
	failed: 'failed',
	blocked: 'blocked',
	upToDate: 'up_to_date',
	updateAvailable: 'update_available'
} as const satisfies Record<string, AutoUpdateRecordStatus>;

export interface AutoUpdateRecord {
	id: string;
	resourceId: string;
	resourceType: string;
	resourceName: string;
	status: AutoUpdateRecordStatus;
	startTime: ISODateString;
	endTime?: ISODateString;
	updateAvailable: boolean;
	updateApplied: boolean;
	oldImageVersions?: Record<string, JSONValue>;
	newImageVersions?: Record<string, JSONValue>;
	error?: string;
	details?: Record<string, JSONValue>;
	createdAt: ISODateString;
	updatedAt?: ISODateString;
}

export interface UpdaterOverviewTotals {
	updated: number;
	failed: number;
	blocked: number;
	containers: number;
	projects: number;
}

export interface UpdaterTrendPoint {
	date: string;
	updated: number;
	failed: number;
}

export interface UpdatedResource {
	name: string;
	project?: string;
	updates: number;
	lastUpdatedAt: ISODateString;
}

export interface RecentUpdate {
	name: string;
	project?: string;
	image?: string;
	updatedAt: ISODateString;
}

export interface UpdaterOverview {
	totals: UpdaterOverviewTotals;
	trend: UpdaterTrendPoint[];
	topContainers: UpdatedResource[];
	topProjects: UpdatedResource[];
	recent: RecentUpdate[];
	projectsUnavailable: boolean;
}

const count = (o: Record<string, unknown>, key: string) => D.coerceNumber(o[key]) ?? 0;

function decodeUpdatedResource(raw: unknown): UpdatedResource {
	const o = D.object(raw, 'UpdatedResource');
	return {
		name: D.optString(o, 'name') ?? '',
		project: D.optString(o, 'project') || undefined,
		updates: count(o, 'updates'),
		lastUpdatedAt: D.optString(o, 'lastUpdatedAt') ?? ''
	};
}

function decodeRecentUpdate(raw: unknown): RecentUpdate {
	const o = D.object(raw, 'RecentUpdate');
	return {
		name: D.optString(o, 'name') ?? '',
		project: D.optString(o, 'project') || undefined,
		image: D.optString(o, 'image') || undefined,
		updatedAt: D.optString(o, 'updatedAt') ?? ''
	};
}

function decodeTrendPoint(raw: unknown): UpdaterTrendPoint {
	const o = D.object(raw, 'UpdaterTrendPoint');
	return {
		date: D.optString(o, 'date') ?? '',
		updated: count(o, 'updated'),
		failed: count(o, 'failed')
	};
}

export const UpdaterOverview = {
	decode(this: void, raw: unknown): UpdaterOverview {
		const o = D.object(raw, 'UpdaterOverview');
		const totals = D.isRecord(o.totals) ? o.totals : {};
		return {
			totals: {
				updated: count(totals, 'updated'),
				failed: count(totals, 'failed'),
				blocked: count(totals, 'blocked'),
				containers: count(totals, 'containers'),
				projects: count(totals, 'projects')
			},
			trend: D.optArray(o, 'trend', decodeTrendPoint) ?? [],
			topContainers: D.optArray(o, 'topContainers', decodeUpdatedResource) ?? [],
			topProjects: D.optArray(o, 'topProjects', decodeUpdatedResource) ?? [],
			recent: D.optArray(o, 'recent', decodeRecentUpdate) ?? [],
			projectsUnavailable: D.optBoolean(o, 'projectsUnavailable') ?? false
		};
	}
} as const;
