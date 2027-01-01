import type { SFSymbol } from 'sf-symbols-typescript';

import { Permission } from '@/sdk/models/role/Permission';
import type { DashboardWidgetLayout } from '@/sdk/models/user/User';
import type { SystemColorName } from '@/theme/colors';

export type CustomWidgetType =
	| 'resourceQuery'
	| 'resource'
	| 'containerStats'
	| 'containerLogs'
	| 'environment';

export type CustomWidgetConfig = NonNullable<DashboardWidgetLayout['config']>;
export type WidgetResourceKind = NonNullable<CustomWidgetConfig['resourceKind']>;
export type WidgetFilterKey = 'status' | 'updates' | 'inUse' | 'label';

export type CustomWidget = {
	id: string;
	type: CustomWidgetType;
	title?: string;
	targetName?: string;
	config: CustomWidgetConfig;
};

type WidgetOption = { value: string; label: string };

export const customWidgetKeyPrefix = 'arcane.dashboardCustomWidgets.';
export const createdWidgetPrefix = 'created-';
export const maximumCustomWidgets = 30;
export const widgetListLimits = [3, 5, 10, 20] as const;
export const defaultWidgetListLimit = 5;
const maximumListLimit = 50;
const maximumTextLength = 256;
export const maximumTitleLength = 80;

export const customWidgetTypes: Record<
	CustomWidgetType,
	{ title: string; systemImage: SFSymbol; tint: SystemColorName }
> = {
	resourceQuery: { title: 'Filtered Resources', systemImage: 'list.bullet', tint: 'blue' },
	resource: { title: 'Container or Project', systemImage: 'cube.box.fill', tint: 'orange' },
	containerStats: { title: 'Container Stats', systemImage: 'chart.xyaxis.line', tint: 'blue' },
	containerLogs: { title: 'Container Logs', systemImage: 'text.alignleft', tint: 'gray' },
	environment: { title: 'Agent', systemImage: 'server.rack', tint: 'teal' }
};

export const customWidgetTypeIDs = Object.keys(customWidgetTypes) as CustomWidgetType[];

export const widgetResourceKinds: Record<
	WidgetResourceKind,
	{
		title: string;
		systemImage: SFSymbol;
		tint: SystemColorName;
		permission: string;
		filters: readonly WidgetFilterKey[];
		statuses: readonly WidgetOption[];
	}
> = {
	containers: {
		title: 'Containers',
		systemImage: 'cube.box.fill',
		tint: 'orange',
		permission: Permission.Containers.list,
		filters: ['status', 'updates', 'label'],
		statuses: [
			{ value: 'running', label: 'Running' },
			{ value: 'stopped', label: 'Stopped' },
			{ value: 'unhealthy', label: 'Unhealthy' },
			{ value: 'exited', label: 'Exited' },
			{ value: 'paused', label: 'Paused' },
			{ value: 'restarting', label: 'Restarting' },
			{ value: 'created', label: 'Created' },
			{ value: 'dead', label: 'Dead' }
		]
	},
	projects: {
		title: 'Projects',
		systemImage: 'folder.fill',
		tint: 'blue',
		permission: Permission.Projects.list,
		filters: ['status', 'updates', 'label'],
		statuses: [
			{ value: 'running', label: 'Running' },
			{ value: 'partially running', label: 'Partially Running' },
			{ value: 'stopped', label: 'Stopped' }
		]
	},
	images: {
		title: 'Images',
		systemImage: 'square.3.layers.3d.top.filled',
		tint: 'purple',
		permission: Permission.Images.list,
		filters: ['inUse', 'updates', 'label'],
		statuses: []
	},
	volumes: {
		title: 'Volumes',
		systemImage: 'externaldrive.fill',
		tint: 'teal',
		permission: Permission.Volumes.list,
		filters: ['inUse', 'label'],
		statuses: []
	},
	networks: {
		title: 'Networks',
		systemImage: 'network',
		tint: 'indigo',
		permission: Permission.Networks.list,
		filters: ['inUse', 'label'],
		statuses: []
	}
};

export const widgetResourceKindIDs = Object.keys(widgetResourceKinds) as WidgetResourceKind[];

export const widgetUsageOptions: readonly WidgetOption[] = [
	{ value: 'true', label: 'In Use' },
	{ value: 'false', label: 'Unused' }
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isCustomType = (value: unknown): value is CustomWidgetType =>
	typeof value === 'string' && Object.hasOwn(customWidgetTypes, value);

const isResourceKind = (value: unknown): value is WidgetResourceKind =>
	typeof value === 'string' && Object.hasOwn(widgetResourceKinds, value);

const text = (value: unknown, limit = maximumTextLength) =>
	typeof value === 'string' ? value.trim().slice(0, limit) || undefined : undefined;

export function widgetListLimit(config: Pick<CustomWidgetConfig, 'limit'>): number {
	const limit = Math.trunc(config.limit ?? defaultWidgetListLimit);
	return Number.isFinite(limit)
		? Math.min(Math.max(limit, 1), maximumListLimit)
		: defaultWidgetListLimit;
}

function decodeConfig(raw: unknown): CustomWidgetConfig {
	const config = isRecord(raw) ? raw : {};
	const environmentIds = Array.isArray(config.environmentIds)
		? [...new Set(config.environmentIds.filter((id) => typeof id === 'string' && id !== ''))]
		: [];
	const filters = Object.entries(isRecord(config.filters) ? config.filters : {}).flatMap(
		([key, value]): [string, string][] => {
			const filter = text(value);
			return filter === undefined ? [] : [[key, filter]];
		}
	);
	const resourceId = text(config.resourceId);
	const search = text(config.search);
	return {
		...(environmentIds.length > 0 ? { environmentIds } : {}),
		...(isResourceKind(config.resourceKind) ? { resourceKind: config.resourceKind } : {}),
		...(resourceId ? { resourceId } : {}),
		...(search ? { search } : {}),
		...(filters.length > 0 ? { filters: Object.fromEntries(filters) } : {}),
		display: config.display === 'list' ? 'list' : 'count',
		limit: widgetListLimit({
			limit: typeof config.limit === 'number' ? config.limit : undefined
		})
	};
}

function decodeWidget(raw: unknown): CustomWidget | undefined {
	if (!isRecord(raw) || typeof raw.id !== 'string' || raw.id === '' || !isCustomType(raw.type))
		return undefined;
	const title = text(raw.title, maximumTitleLength);
	const targetName = text(raw.targetName);
	return {
		id: raw.id,
		type: raw.type,
		...(title ? { title } : {}),
		...(targetName ? { targetName } : {}),
		config: decodeConfig(raw.config)
	};
}

export const customWidgetFromServer = (widget: DashboardWidgetLayout): CustomWidget | undefined =>
	decodeWidget(widget);

export function decodeCreatedWidgets(raw: string): CustomWidget[] {
	if (raw === '') return [];
	try {
		const parsed: unknown = JSON.parse(raw);
		const widgets = Array.isArray(parsed) ? parsed.flatMap((item) => decodeWidget(item) ?? []) : [];
		return widgets.filter(
			(widget, index) => widgets.findIndex((other) => other.id === widget.id) === index
		);
	} catch {
		return [];
	}
}

export const isCreatedWidget = (widget: Pick<CustomWidget, 'id'>) =>
	widget.id.startsWith(createdWidgetPrefix);

export const customWidgetIsTile = ({ type, config }: CustomWidget) =>
	type === 'resourceQuery' && config.display !== 'list';

export function customWidgetAppearance({ type, title, config }: CustomWidget) {
	const kind = config.resourceKind && widgetResourceKinds[config.resourceKind];
	const fallback = customWidgetTypes[type];
	if (type === 'resourceQuery' && kind)
		return { title: title ?? kind.title, systemImage: kind.systemImage, tint: kind.tint };
	if (type === 'resource' && kind)
		return {
			title: title ?? (config.resourceKind === 'projects' ? 'Project' : 'Container'),
			systemImage: kind.systemImage,
			tint: kind.tint
		};
	return { ...fallback, title: title ?? fallback.title };
}

export const customWidgetLabel = (widget: CustomWidget): string =>
	widget.title ?? widget.targetName ?? customWidgetAppearance(widget).title;

export type WidgetDraft = {
	type: CustomWidgetType;
	title: string;
	environmentIds: string[];
	resourceKind: WidgetResourceKind;
	resourceId: string;
	targetName: string;
	search: string;
	filters: Partial<Record<string, string>>;
	display: 'count' | 'list';
	limit: number;
};

export const emptyWidgetDraft: WidgetDraft = {
	type: 'resourceQuery',
	title: '',
	environmentIds: [],
	resourceKind: 'containers',
	resourceId: '',
	targetName: '',
	search: '',
	filters: {},
	display: 'count',
	limit: defaultWidgetListLimit
};

export function draftFromWidget({ type, title, targetName, config }: CustomWidget): WidgetDraft {
	return {
		type,
		title: title ?? '',
		environmentIds: config.environmentIds ?? [],
		resourceKind: config.resourceKind ?? 'containers',
		resourceId: config.resourceId ?? '',
		targetName: targetName ?? '',
		search: config.search ?? '',
		filters: config.filters ?? {},
		display: config.display ?? 'count',
		limit: widgetListLimit(config)
	};
}

export function draftForType(draft: WidgetDraft, type: CustomWidgetType): WidgetDraft {
	if (type === draft.type) return draft;
	return {
		...emptyWidgetDraft,
		type,
		title: draft.title,
		environmentIds: type === 'resourceQuery' ? [] : draft.environmentIds.slice(0, 1)
	};
}

export function draftForKind(draft: WidgetDraft, resourceKind: WidgetResourceKind): WidgetDraft {
	if (resourceKind === draft.resourceKind) return draft;
	const allowed = widgetResourceKinds[resourceKind].filters.filter((key) => key !== 'status');
	return {
		...draft,
		resourceKind,
		resourceId: '',
		targetName: '',
		filters: Object.fromEntries(
			Object.entries(draft.filters).filter(([key]) => (allowed as string[]).includes(key))
		)
	};
}

export function draftWithFilter(draft: WidgetDraft, key: WidgetFilterKey, value: string) {
	const { [key]: _removed, ...rest } = draft.filters;
	return { ...draft, filters: value === '' ? rest : { ...rest, [key]: value } };
}

export function draftWithEnvironment(draft: WidgetDraft, id: string): WidgetDraft {
	if (draft.type !== 'resourceQuery')
		return draft.environmentIds[0] === id
			? draft
			: { ...draft, environmentIds: [id], resourceId: '', targetName: '' };
	return {
		...draft,
		environmentIds: draft.environmentIds.includes(id)
			? draft.environmentIds.filter((other) => other !== id)
			: [...draft.environmentIds, id]
	};
}

export const widgetNeedsResource = (type: CustomWidgetType) =>
	type === 'resource' || type === 'containerStats' || type === 'containerLogs';

export function draftIsComplete(draft: WidgetDraft): boolean {
	if (draft.type === 'resourceQuery') return true;
	if (draft.environmentIds[0] === undefined) return false;
	return !widgetNeedsResource(draft.type) || draft.resourceId !== '';
}

export function widgetFromDraft(id: string, draft: WidgetDraft): CustomWidget {
	const isQuery = draft.type === 'resourceQuery';
	const config: CustomWidgetConfig = {
		environmentIds: isQuery ? draft.environmentIds : draft.environmentIds.slice(0, 1),
		resourceKind: draft.type === 'environment' ? undefined : draft.resourceKind,
		resourceId: widgetNeedsResource(draft.type) ? draft.resourceId : undefined,
		...(isQuery
			? {
					search: draft.search,
					filters: draft.filters as Record<string, string>,
					display: draft.display,
					limit: draft.limit
				}
			: {})
	};
	const title = text(draft.title, maximumTitleLength);
	const targetName = isQuery ? undefined : text(draft.targetName);
	return {
		id,
		type: draft.type,
		...(title ? { title } : {}),
		...(targetName ? { targetName } : {}),
		config: decodeConfig(config)
	};
}

export function queryFilterText(config: CustomWidgetConfig): string | undefined {
	const kind = config.resourceKind && widgetResourceKinds[config.resourceKind];
	const filters = config.filters ?? {};
	const parts = [
		kind?.statuses.find((status) => status.value === filters['status'])?.label,
		widgetUsageOptions.find((option) => option.value === filters['inUse'])?.label,
		filters['updates'] === 'has_update' ? 'Updates available' : undefined,
		filters['label'],
		config.search ? `“${config.search}”` : undefined
	].filter((part) => part !== undefined);
	return parts.length > 0 ? parts.join(' · ') : undefined;
}
