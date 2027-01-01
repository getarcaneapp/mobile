import { describe, expect, it } from 'vite-plus/test';

import {
	customWidgetFromServer,
	customWidgetIsTile,
	customWidgetLabel,
	decodeCreatedWidgets,
	draftForKind,
	draftForType,
	draftFromWidget,
	draftIsComplete,
	draftWithEnvironment,
	draftWithFilter,
	emptyWidgetDraft,
	queryFilterText,
	widgetFromDraft,
	type CustomWidget
} from '../custom-widgets';
import {
	availableWidgets,
	availableWidgetSections,
	DashboardWidget,
	groupVisibleWidgets,
	resolveDashboardLayout,
	setWidgetHidden
} from '../dashboard-widgets';

const grid = { x: 0, y: 0, w: 4, h: 4 };
const stopped: CustomWidget = {
	id: 'created-1',
	type: 'resourceQuery',
	title: 'Stopped',
	config: {
		resourceKind: 'containers',
		filters: { status: 'stopped' },
		display: 'count',
		limit: 5
	}
};

describe('widget drafts', () => {
	it('round-trips a query and drops empty values', () => {
		const draft = draftWithFilter(
			{ ...emptyWidgetDraft, title: ' Stopped ', search: '  ' },
			'status',
			'stopped'
		);
		expect(widgetFromDraft('created-1', draft)).toEqual(stopped);
		expect(draftFromWidget(stopped).filters).toEqual({ status: 'stopped' });
		expect(draftWithFilter(draft, 'status', '').filters).toEqual({});
	});

	it('keeps only the filters the next resource supports', () => {
		const draft = {
			...emptyWidgetDraft,
			filters: { status: 'running', updates: 'has_update', label: 'app' }
		};
		expect(draftForKind(draft, 'images').filters).toEqual({ updates: 'has_update', label: 'app' });
		expect(draftForKind(draft, 'volumes').filters).toEqual({ label: 'app' });
	});

	it('needs an agent and a resource for single-resource widgets', () => {
		let draft = draftForType(emptyWidgetDraft, 'containerStats');
		expect(draftIsComplete(draft)).toBe(false);
		draft = { ...draftWithEnvironment(draft, '0'), resourceId: 'c1' };
		expect(draftIsComplete(draft)).toBe(true);
		expect(draftWithEnvironment(draft, '1')).toMatchObject({
			environmentIds: ['1'],
			resourceId: ''
		});
		expect(
			draftIsComplete({ ...emptyWidgetDraft, type: 'environment', environmentIds: ['0'] })
		).toBe(true);
	});

	it('remembers the picked name to tell widgets apart until it has a title', () => {
		const draft = {
			...draftForType(emptyWidgetDraft, 'resource'),
			environmentIds: ['0'],
			resourceId: 'c1',
			targetName: 'web'
		};
		const widget = widgetFromDraft('created-2', draft);
		expect(customWidgetLabel(widget)).toBe('web');
		expect(customWidgetLabel({ ...widget, title: 'Front' })).toBe('Front');
		expect(decodeCreatedWidgets(JSON.stringify([widget]))).toEqual([widget]);
		expect(draftForKind(draft, 'projects')).toMatchObject({ resourceId: '', targetName: '' });
	});

	it('describes the filters', () => {
		expect(queryFilterText(stopped.config)).toBe('Stopped');
		expect(queryFilterText({ resourceKind: 'images', filters: { inUse: 'false' } })).toBe('Unused');
		expect(queryFilterText({ resourceKind: 'images' })).toBeUndefined();
	});
});

describe('stored widgets', () => {
	it('ignores broken entries and duplicates', () => {
		const raw = JSON.stringify([stopped, stopped, { id: 'x', type: 'plugin' }, null, { type: 1 }]);
		expect(decodeCreatedWidgets(raw)).toEqual([stopped]);
		expect(decodeCreatedWidgets('nope')).toEqual([]);
	});

	it('reads the widgets created on the web and skips the built-in ones', () => {
		const widget = customWidgetFromServer({
			...grid,
			id: 'abc',
			type: 'resourceQuery',
			config: { resourceKind: 'projects', display: 'list', limit: 500 }
		});
		expect(widget?.config.limit).toBe(50);
		expect(widget && customWidgetIsTile(widget)).toBe(false);
		expect(customWidgetFromServer({ ...grid, id: 'healthy', type: 'healthy' })).toBeUndefined();
		expect(customWidgetFromServer({ ...grid, id: 'plugin:x', type: 'plugin' })).toBeUndefined();
	});
});

describe('custom widgets in the layout', () => {
	const web = { ...grid, id: 'abc', type: 'environment', config: { environmentIds: ['0'] } };

	it('places web widgets where the web has them and offers the created ones', () => {
		const layout = resolveDashboardLayout({
			stored: undefined,
			server: [
				{ ...grid, id: 'healthy' },
				{ ...web, y: 1 },
				{ ...grid, y: 2, id: 'jobs' }
			],
			created: [stopped]
		});
		const shown = layout.filter((entry) => !entry.hidden).map((entry) => entry.id);
		expect(shown.indexOf('abc')).toBeLessThan(shown.indexOf('jobs'));
		expect(layout.find((entry) => entry.id === stopped.id)?.hidden).toBe(true);
		expect(availableWidgetSections(layout.filter((entry) => entry.hidden))[0]).toMatchObject({
			id: 'custom',
			entries: [{ id: stopped.id }]
		});
	});

	it('round-trips through the stored order and forgets deleted widgets', () => {
		const base = resolveDashboardLayout({ stored: undefined, server: [web], created: [stopped] });
		const stored = DashboardWidget.decode(
			DashboardWidget.encode(setWidgetHidden(base, stopped.id, false))
		);
		const again = resolveDashboardLayout({ stored, server: [web], created: [stopped] });
		expect(again.find((entry) => entry.id === stopped.id)).toEqual({
			id: stopped.id,
			hidden: false,
			custom: stopped
		});
		const without = resolveDashboardLayout({ stored, server: [], created: [] });
		expect(without.every((entry) => entry.custom === undefined)).toBe(true);
		expect(without).toHaveLength(DashboardWidget.allCases.length);
	});

	it('groups count widgets with the tiles and leaves custom widgets out on v2', () => {
		const entries = [
			{ id: 'healthy' as const, hidden: false },
			{ id: stopped.id, hidden: false, custom: stopped }
		];
		expect(groupVisibleWidgets(entries).map((group) => group.key)).toEqual(['healthy|created-1']);
		expect(availableWidgets(entries, false).map((entry) => entry.id)).toEqual(['healthy']);
	});
});
