import type { SFSymbol } from 'sf-symbols-typescript';

import type { DashboardWidgetLayout } from '@/sdk/models/user/User';
import type { SystemColorName } from '@/theme/colors';

import {
	customWidgetAppearance,
	customWidgetFromServer,
	customWidgetIsTile,
	customWidgetLabel,
	type CustomWidget
} from './custom-widgets';

export type DashboardWidgetID =
	| 'healthy'
	| 'attentionCount'
	| 'updates'
	| 'risk'
	| 'unhealthy'
	| 'stopped'
	| 'volumes'
	| 'reclaimableTotal'
	| 'environments'
	| 'containers'
	| 'projects'
	| 'images'
	| 'usage'
	| 'cpu'
	| 'hostMemory'
	| 'disk'
	| 'throughput'
	| 'temperature'
	| 'busiest'
	| 'memory'
	| 'network'
	| 'attention'
	| 'activity'
	| 'jobs'
	| 'vulnerabilities'
	| 'riskTrend'
	| 'reclaimable'
	| 'pinned';

export type DashboardWidgetCategory = 'summary' | 'live' | 'resources' | 'security' | 'activity';

export const dashboardWidgetCategories: { id: DashboardWidgetCategory; title: string }[] = [
	{ id: 'summary', title: 'Tiles' },
	{ id: 'live', title: 'Live Usage' },
	{ id: 'resources', title: 'Resources' },
	{ id: 'security', title: 'Security' },
	{ id: 'activity', title: 'Activity' }
];

export type DashboardWidgetAppearance = {
	title: string;
	systemImage: SFSymbol;
	tint: SystemColorName;
};

type DashboardWidgetInfo = DashboardWidgetAppearance & {
	category: DashboardWidgetCategory;
	requiresV3: boolean;
};

export type DashboardWidgetEntry =
	| { id: DashboardWidgetID; hidden: boolean; custom?: undefined }
	| { id: string; hidden: boolean; custom: CustomWidget };

export type StoredDashboardLayout = { order: string[]; hidden: string[] };

export type DashboardWidgetGroup =
	| { kind: 'stats'; key: string; entries: DashboardWidgetEntry[] }
	| { kind: 'panel'; key: string; entry: DashboardWidgetEntry };

const serverWidgets: ReadonlySet<DashboardWidgetID> = new Set<DashboardWidgetID>([
	'healthy',
	'attentionCount',
	'updates',
	'risk',
	'reclaimableTotal',
	'environments',
	'attention',
	'activity',
	'jobs',
	'reclaimable',
	'memory',
	'network'
]);

const shown = (id: DashboardWidgetID): DashboardWidgetEntry => ({ id, hidden: false });
const available = (id: DashboardWidgetID): DashboardWidgetEntry => ({ id, hidden: true });

const widgetInfo = {
	healthy: {
		title: 'Healthy',
		systemImage: 'server.rack',
		tint: 'teal',
		category: 'summary',
		requiresV3: false
	},
	attentionCount: {
		title: 'Attention',
		systemImage: 'exclamationmark.triangle.fill',
		tint: 'orange',
		category: 'summary',
		requiresV3: false
	},
	updates: {
		title: 'Updates',
		systemImage: 'arrow.triangle.2.circlepath',
		tint: 'green',
		category: 'summary',
		requiresV3: false
	},
	risk: {
		title: 'Risk Score',
		systemImage: 'exclamationmark.shield.fill',
		tint: 'red',
		category: 'summary',
		requiresV3: true
	},
	unhealthy: {
		title: 'Unhealthy',
		systemImage: 'heart.slash.fill',
		tint: 'red',
		category: 'summary',
		requiresV3: false
	},
	stopped: {
		title: 'Stopped',
		systemImage: 'stop.circle.fill',
		tint: 'gray',
		category: 'summary',
		requiresV3: false
	},
	volumes: {
		title: 'Volumes',
		systemImage: 'externaldrive.fill',
		tint: 'teal',
		category: 'summary',
		requiresV3: false
	},
	reclaimableTotal: {
		title: 'Reclaimable',
		systemImage: 'trash.fill',
		tint: 'gray',
		category: 'summary',
		requiresV3: true
	},
	environments: {
		title: 'Agents',
		systemImage: 'square.stack.3d.up.fill',
		tint: 'blue',
		category: 'resources',
		requiresV3: false
	},
	containers: {
		title: 'Containers',
		systemImage: 'cube.box.fill',
		tint: 'orange',
		category: 'resources',
		requiresV3: false
	},
	projects: {
		title: 'Projects',
		systemImage: 'folder.fill',
		tint: 'blue',
		category: 'resources',
		requiresV3: true
	},
	images: {
		title: 'Images',
		systemImage: 'square.3.layers.3d.top.filled',
		tint: 'purple',
		category: 'resources',
		requiresV3: false
	},
	usage: {
		title: 'Usage',
		systemImage: 'chart.xyaxis.line',
		tint: 'blue',
		category: 'live',
		requiresV3: false
	},
	cpu: {
		title: 'CPU',
		systemImage: 'cpu.fill',
		tint: 'blue',
		category: 'live',
		requiresV3: false
	},
	hostMemory: {
		title: 'Memory',
		systemImage: 'memorychip.fill',
		tint: 'purple',
		category: 'live',
		requiresV3: false
	},
	disk: {
		title: 'Disk',
		systemImage: 'internaldrive.fill',
		tint: 'teal',
		category: 'live',
		requiresV3: false
	},
	throughput: {
		title: 'Network',
		systemImage: 'arrow.up.arrow.down.circle',
		tint: 'green',
		category: 'live',
		requiresV3: true
	},
	temperature: {
		title: 'Temperature',
		systemImage: 'thermometer.medium',
		tint: 'orange',
		category: 'live',
		requiresV3: true
	},
	busiest: {
		title: 'Busiest Containers',
		systemImage: 'flame.fill',
		tint: 'orange',
		category: 'live',
		requiresV3: false
	},
	memory: {
		title: 'Top Memory',
		systemImage: 'memorychip.fill',
		tint: 'purple',
		category: 'live',
		requiresV3: false
	},
	network: {
		title: 'Top Network',
		systemImage: 'network',
		tint: 'teal',
		category: 'live',
		requiresV3: true
	},
	attention: {
		title: 'Needs Attention',
		systemImage: 'exclamationmark.bubble.fill',
		tint: 'orange',
		category: 'activity',
		requiresV3: false
	},
	activity: {
		title: 'Recent Activity',
		systemImage: 'clock.arrow.circlepath',
		tint: 'purple',
		category: 'activity',
		requiresV3: true
	},
	jobs: {
		title: 'Upcoming Jobs',
		systemImage: 'calendar.badge.clock',
		tint: 'blue',
		category: 'activity',
		requiresV3: false
	},
	vulnerabilities: {
		title: 'Vulnerabilities',
		systemImage: 'ladybug.fill',
		tint: 'red',
		category: 'security',
		requiresV3: true
	},
	riskTrend: {
		title: 'Risk Trend',
		systemImage: 'gauge.with.dots.needle.33percent',
		tint: 'blue',
		category: 'security',
		requiresV3: true
	},
	reclaimable: {
		title: 'Reclaimable Space',
		systemImage: 'externaldrive.fill.badge.minus',
		tint: 'gray',
		category: 'resources',
		requiresV3: true
	},
	pinned: {
		title: 'Pinned',
		systemImage: 'pin.fill',
		tint: 'yellow',
		category: 'resources',
		requiresV3: false
	}
} satisfies Record<DashboardWidgetID, DashboardWidgetInfo>;

export const DashboardWidget = {
	preferenceKeyPrefix: 'arcane.dashboardWidgets.',

	allCases: Object.keys(widgetInfo) as DashboardWidgetID[],

	defaults: [
		shown('healthy'),
		shown('attentionCount'),
		shown('updates'),
		shown('risk'),
		shown('environments'),
		shown('usage'),
		shown('busiest'),
		shown('attention'),
		shown('activity'),
		shown('reclaimable'),
		shown('jobs'),
		shown('memory'),
		shown('pinned'),
		available('unhealthy'),
		available('stopped'),
		available('volumes'),
		available('cpu'),
		available('hostMemory'),
		available('disk'),
		available('throughput'),
		available('temperature'),
		available('network'),
		available('containers'),
		available('projects'),
		available('images'),
		available('vulnerabilities'),
		available('riskTrend'),
		available('reclaimableTotal')
	] as DashboardWidgetEntry[],

	info: widgetInfo as Record<DashboardWidgetID, DashboardWidgetInfo>,

	preferenceKey(serverURL: string): string {
		return `${DashboardWidget.preferenceKeyPrefix}${serverURL}`;
	},

	isKnown(this: void, value: string): value is DashboardWidgetID {
		return (DashboardWidget.allCases as string[]).includes(value);
	},

	decode(raw: string | undefined): StoredDashboardLayout | undefined {
		if (!raw) return undefined;
		try {
			const parsed = JSON.parse(raw) as { order?: unknown; hidden?: unknown };
			const ids = (value: unknown) =>
				Array.isArray(value)
					? [...new Set(value.filter((id): id is string => typeof id === 'string'))]
					: [];
			const order = ids(parsed.order);
			return order.some(DashboardWidget.isKnown)
				? { order, hidden: ids(parsed.hidden) }
				: undefined;
		} catch {
			return undefined;
		}
	},

	encode(entries: readonly DashboardWidgetEntry[]): string {
		return JSON.stringify({
			order: entries.map((entry) => entry.id),
			hidden: entries.filter((entry) => entry.hidden).map((entry) => entry.id)
		});
	}
} as const;

function placedByVisibility(entries: readonly DashboardWidgetEntry[]): DashboardWidgetEntry[] {
	return [...entries.filter((entry) => !entry.hidden), ...entries.filter((entry) => entry.hidden)];
}

function withMissingDefaults(entries: DashboardWidgetEntry[]): DashboardWidgetEntry[] {
	const result = [...entries];
	DashboardWidget.defaults.forEach((fallback, index) => {
		if (result.some((entry) => entry.id === fallback.id)) return;
		const previous = DashboardWidget.defaults
			.slice(0, index)
			.reverse()
			.find((entry) => result.some((other) => other.id === entry.id));
		const at = previous ? result.findIndex((entry) => entry.id === previous.id) + 1 : 0;
		result.splice(at, 0, { ...fallback });
	});
	return placedByVisibility(result);
}

function withMissingCustom(
	entries: DashboardWidgetEntry[],
	custom: readonly CustomWidget[]
): DashboardWidgetEntry[] {
	const missing = custom.filter((widget) => !entries.some((entry) => entry.id === widget.id));
	return [
		...entries,
		...missing.map((widget) => ({ id: widget.id, hidden: true, custom: widget }))
	];
}

export function layoutFromServer(
	server: readonly DashboardWidgetLayout[] | undefined
): DashboardWidgetEntry[] | undefined {
	const known = (server ?? []).flatMap(
		(widget): { widget: DashboardWidgetLayout; entry: DashboardWidgetEntry }[] => {
			const hidden = widget.hidden ?? false;
			if (DashboardWidget.isKnown(widget.id))
				return serverWidgets.has(widget.id) ? [{ widget, entry: { id: widget.id, hidden } }] : [];
			const custom = customWidgetFromServer(widget);
			return custom ? [{ widget, entry: { id: custom.id, hidden, custom } }] : [];
		}
	);
	if (known.length === 0) return undefined;
	const ordered = known
		.filter(({ entry }, index) => known.findIndex((other) => other.entry.id === entry.id) === index)
		.sort(
			(a, b) =>
				Number(a.entry.hidden) - Number(b.entry.hidden) ||
				(a.widget.y ?? 0) - (b.widget.y ?? 0) ||
				(a.widget.x ?? 0) - (b.widget.x ?? 0)
		)
		.map(({ entry }) => entry);
	return withMissingDefaults(ordered);
}

export function resolveDashboardLayout(input: {
	stored: StoredDashboardLayout | undefined;
	server: readonly DashboardWidgetLayout[] | undefined;
	created?: readonly CustomWidget[];
}): DashboardWidgetEntry[] {
	const fromServer = (input.server ?? []).flatMap((widget) => customWidgetFromServer(widget) ?? []);
	const custom = [...(input.created ?? []), ...fromServer];
	if (input.stored) {
		const hidden = new Set(input.stored.hidden);
		const ordered = input.stored.order.flatMap((id): DashboardWidgetEntry[] => {
			if (DashboardWidget.isKnown(id)) return [{ id, hidden: hidden.has(id) }];
			const widget = custom.find((entry) => entry.id === id);
			return widget ? [{ id, hidden: hidden.has(id), custom: widget }] : [];
		});
		return withMissingCustom(withMissingDefaults(ordered), custom);
	}
	return withMissingCustom(
		layoutFromServer(input.server) ?? DashboardWidget.defaults.map((entry) => ({ ...entry })),
		custom
	);
}

export function availableWidgets(
	entries: readonly DashboardWidgetEntry[],
	supportsV3: boolean
): DashboardWidgetEntry[] {
	return entries.filter(
		(entry) => supportsV3 || (!entry.custom && !DashboardWidget.info[entry.id].requiresV3)
	);
}

export const widgetAppearance = (entry: DashboardWidgetEntry): DashboardWidgetAppearance =>
	entry.custom ? customWidgetAppearance(entry.custom) : DashboardWidget.info[entry.id];

export const widgetLabel = (entry: DashboardWidgetEntry): string =>
	entry.custom ? customWidgetLabel(entry.custom) : DashboardWidget.info[entry.id].title;

export const widgetIsTile = (entry: DashboardWidgetEntry): boolean =>
	entry.custom
		? customWidgetIsTile(entry.custom)
		: DashboardWidget.info[entry.id].category === 'summary';

export function groupVisibleWidgets(
	entries: readonly DashboardWidgetEntry[]
): DashboardWidgetGroup[] {
	const groups: DashboardWidgetGroup[] = [];
	for (const entry of entries) {
		if (entry.hidden) continue;
		const last = groups[groups.length - 1];
		if (!widgetIsTile(entry)) groups.push({ kind: 'panel', key: entry.id, entry });
		else if (last?.kind === 'stats') {
			last.entries.push(entry);
			last.key = last.entries.map(({ id }) => id).join('|');
		} else groups.push({ kind: 'stats', key: entry.id, entries: [entry] });
	}
	return groups;
}

export type AvailableWidgetSection = {
	id: DashboardWidgetCategory | 'custom';
	title: string;
	entries: DashboardWidgetEntry[];
};

export function availableWidgetSections(
	hidden: readonly DashboardWidgetEntry[]
): AvailableWidgetSection[] {
	const sections: AvailableWidgetSection[] = [
		{ id: 'custom', title: 'Your Widgets', entries: hidden.filter((entry) => entry.custom) },
		...dashboardWidgetCategories.map((category) => ({
			...category,
			entries: hidden
				.filter((entry) => !entry.custom && DashboardWidget.info[entry.id].category === category.id)
				.sort((a, b) => widgetLabel(a).localeCompare(widgetLabel(b)))
		}))
	];
	return sections.filter((section) => section.entries.length > 0);
}

export function moveWidgetEntries(
	entries: readonly DashboardWidgetEntry[],
	sourceIndices: readonly number[],
	destination: number
): DashboardWidgetEntry[] {
	const moving = sourceIndices
		.map((index) => entries[index])
		.filter((entry): entry is DashboardWidgetEntry => entry !== undefined);
	const remaining = entries.filter((_, index) => !sourceIndices.includes(index));
	const insertAt = destination - sourceIndices.filter((index) => index < destination).length;
	remaining.splice(insertAt, 0, ...moving);
	return remaining;
}

export function setWidgetHidden(
	entries: readonly DashboardWidgetEntry[],
	id: string,
	hidden: boolean
): DashboardWidgetEntry[] {
	const current = entries.find((entry) => entry.id === id);
	if (!current) return [...entries];
	const others = entries.filter((entry) => entry.id !== id);
	return placedByVisibility(
		hidden
			? [...others, { ...current, hidden }]
			: [
					...others.filter((entry) => !entry.hidden),
					{ ...current, hidden },
					...others.filter((entry) => entry.hidden)
				]
	);
}
