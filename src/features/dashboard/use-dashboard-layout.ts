import { randomUUID } from 'expo-crypto';

import { useStoredString } from '@/core/storage';
import { useClientManager } from '@/stores/client-manager';

import {
	createdWidgetPrefix,
	customWidgetKeyPrefix,
	decodeCreatedWidgets,
	maximumCustomWidgets,
	widgetFromDraft,
	type WidgetDraft
} from './custom-widgets';
import {
	availableWidgets,
	availableWidgetSections,
	DashboardWidget,
	moveWidgetEntries,
	resolveDashboardLayout,
	setWidgetHidden,
	type DashboardWidgetEntry
} from './dashboard-widgets';

export function useDashboardLayout() {
	const serverURL = useClientManager((s) => s.serverURL);
	const serverLayout = useClientManager((s) => s.currentUser?.preferences?.dashboardLayout);
	const supportsV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const [stored, setStored] = useStoredString(DashboardWidget.preferenceKey(serverURL), '');
	const [storedWidgets, setStoredWidgets] = useStoredString(
		`${customWidgetKeyPrefix}${serverURL}`,
		''
	);
	const created = decodeCreatedWidgets(storedWidgets);

	const resolved = resolveDashboardLayout({
		stored: DashboardWidget.decode(stored),
		server: serverLayout,
		created
	});
	const entries = availableWidgets(resolved, supportsV3);
	const unavailable = resolved.filter((entry) => !entries.includes(entry));
	const save = (next: DashboardWidgetEntry[]) =>
		setStored(DashboardWidget.encode([...next, ...unavailable]));
	const visible = entries.filter((entry) => !entry.hidden);
	const hidden = entries.filter((entry) => entry.hidden);

	return {
		entries,
		visible,
		hidden,
		availableSections: availableWidgetSections(hidden),
		canCreate: supportsV3 && created.length < maximumCustomWidgets,
		isCustomized: DashboardWidget.decode(stored) !== undefined,
		move: (sourceIndices: number[], destination: number) =>
			save([...moveWidgetEntries(visible, sourceIndices, destination), ...hidden]),
		moveBy: (id: string, delta: number) => {
			const index = visible.findIndex((entry) => entry.id === id);
			const target = index + delta;
			if (index < 0 || target < 0 || target >= visible.length) return;
			save([...moveWidgetEntries(visible, [index], delta > 0 ? target + 1 : target), ...hidden]);
		},
		hide: (ids: string[]) =>
			save(ids.reduce((next, id) => setWidgetHidden(next, id, true), entries)),
		show: (id: string) => save(setWidgetHidden(entries, id, false)),
		created: (id: string | undefined) => created.find((widget) => widget.id === id),
		saveWidget: (draft: WidgetDraft, existingID?: string) => {
			const widget = widgetFromDraft(existingID ?? `${createdWidgetPrefix}${randomUUID()}`, draft);
			if (existingID !== undefined) {
				setStoredWidgets(
					JSON.stringify(created.map((other) => (other.id === existingID ? widget : other)))
				);
				return;
			}
			setStoredWidgets(JSON.stringify([...created, widget]));
			save([...visible, { id: widget.id, hidden: false, custom: widget }, ...hidden]);
		},
		deleteWidget: (id: string) => {
			setStoredWidgets(JSON.stringify(created.filter((widget) => widget.id !== id)));
			if (DashboardWidget.decode(stored)) save(entries.filter((entry) => entry.id !== id));
		},
		reset: () => setStored('')
	};
}

export type DashboardLayoutModel = ReturnType<typeof useDashboardLayout>;
