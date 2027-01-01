import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';

import { usePermissionCheck } from '@/core/auth/permissions';
import { friendlyErrorMessage } from '@/core/errors';
import { containerDisplayName } from '@/features/containers/container-model';
import { useDebounced } from '@/features/containers/hooks';
import {
	customWidgetTypeIDs,
	customWidgetTypes,
	draftForKind,
	draftForType,
	draftFromWidget,
	draftIsComplete,
	draftWithEnvironment,
	draftWithFilter,
	emptyWidgetDraft,
	widgetListLimits,
	widgetNeedsResource,
	widgetResourceKindIDs,
	widgetResourceKinds,
	widgetUsageOptions,
	type CustomWidgetType,
	type WidgetDraft,
	type WidgetFilterKey,
	type WidgetResourceKind
} from '@/features/dashboard/custom-widgets';
import { displayName } from '@/features/dashboard/dashboard-logic';
import { useDashboardLayout } from '@/features/dashboard/use-dashboard-layout';
import type { ArcaneClient } from '@/sdk/client/ArcaneClient';
import { useClientManager } from '@/stores/client-manager';
import { useEnvironmentsStore } from '@/stores/environments-store';
import { presentDeleteConfirmation } from '@/ui/components/delete-confirmation';
import { ListUX } from '@/ui/components/paginated-list.types';
import { useChangedSinceOpen, useUnsavedChanges } from '@/ui/components/use-unsaved-changes';

const resourceOptionLimit = 20;

export type WidgetResourceOption = { id: string; name: string };
type Options = { key: string; items: WidgetResourceOption[]; error?: string };

async function loadOptions(client: ArcaneClient, key: string): Promise<WidgetResourceOption[]> {
	const [kind, envID = '', search = ''] = JSON.parse(key) as string[];
	const query = {
		search: search === '' ? undefined : search,
		start: 0,
		limit: resourceOptionLimit
	};
	if (kind === 'projects') {
		const page = await client.projects.list({ envID, query });
		return page.data.map(({ id, name }) => ({ id, name }));
	}
	const page = await client.containers.list({ envID, query });
	return page.data.map((container) => ({
		id: container.id,
		name: containerDisplayName(container)
	}));
}

function useResourceOptions(draft: WidgetDraft, search: string) {
	const client = useClientManager((s) => s.client);
	const term = useDebounced(search.trim(), ListUX.searchDebounce);
	const environmentID = draft.environmentIds[0];
	const key =
		widgetNeedsResource(draft.type) && environmentID !== undefined
			? JSON.stringify([draft.resourceKind, environmentID, term])
			: undefined;
	const [options, setOptions] = useState<Options>();
	useEffect(() => {
		if (!client || key === undefined) return;
		const controller = new AbortController();
		loadOptions(client.withSignal(controller.signal), key)
			.then((items) => {
				if (!controller.signal.aborted) setOptions({ key, items });
			})
			.catch((error: unknown) => {
				if (!controller.signal.aborted)
					setOptions({ key, items: [], error: friendlyErrorMessage(error) });
			});
		return () => controller.abort();
	}, [client, key]);
	const sameSource =
		options !== undefined &&
		key !== undefined &&
		(JSON.parse(options.key) as string[]).slice(0, 2).join() ===
			(JSON.parse(key) as string[]).slice(0, 2).join();
	const items = sameSource ? options.items : [];
	const selected = draft.resourceId;
	const isMissing = selected !== '' && !items.some((item) => item.id === selected);
	return {
		isNeeded: key !== undefined,
		isLoading: key !== undefined && !sameSource,
		error: sameSource ? options.error : undefined,
		items:
			isMissing && search.trim() === '' && sameSource
				? [{ id: selected, name: draft.targetName || selected.slice(0, 12) }, ...items]
				: items
	};
}

const anyOption = { value: '', label: 'Any' };
const options = <Value extends string>(
	ids: readonly Value[],
	titles: Record<Value, { title: string }>
) => ids.map((value) => ({ value, label: titles[value].title }));

export function useDashboardWidgetForm() {
	const { id } = useLocalSearchParams<{ id?: string }>();
	const router = useRouter();
	const layout = useDashboardLayout();
	const can = usePermissionCheck();
	const environments = useEnvironmentsStore((s) => s.environments);
	const existing = layout.created(id);
	const [edited, setEdited] = useState<WidgetDraft>(() =>
		existing ? draftFromWidget(existing) : emptyWidgetDraft
	);
	const [search, setSearch] = useState('');

	useEffect(() => {
		void useEnvironmentsStore.getState().load({});
	}, []);

	const kind = widgetResourceKinds[edited.resourceKind];
	const agents = environments
		.filter(
			(environment) =>
				environment.enabled &&
				(edited.type === 'environment' || can(kind.permission, environment.id))
		)
		.map((environment) => ({ id: environment.id, name: displayName(environment) }));
	const isQuery = edited.type === 'resourceQuery';
	const onlyAgent = agents.length === 1 ? agents[0] : undefined;
	const draft =
		!isQuery && edited.environmentIds.length === 0 && onlyAgent
			? { ...edited, environmentIds: [onlyAgent.id] }
			: edited;
	const resources = useResourceOptions(draft, search);
	const hasChanges = useChangedSinceOpen(edited);
	const leave = useUnsavedChanges(hasChanges);

	const setKind = (next: WidgetResourceKind) => {
		setSearch('');
		setEdited(draftForKind(draft, next));
	};
	const setFilter = (key: WidgetFilterKey, value: string) =>
		setEdited(draftWithFilter(draft, key, value));

	return {
		isEditing: existing !== undefined,
		draft,
		isQuery,
		canSave: draftIsComplete(draft) && (existing === undefined || hasChanges),
		titlePlaceholder: isQuery ? kind.title : customWidgetTypes[draft.type].title,
		typeOptions: options(customWidgetTypeIDs, customWidgetTypes),
		kindOptions: options(
			draft.type === 'resource'
				? (['containers', 'projects'] as WidgetResourceKind[])
				: widgetResourceKindIDs,
			widgetResourceKinds
		),
		displayOptions: [
			{ value: 'count' as const, label: 'Tile' },
			{ value: 'list' as const, label: 'List' }
		],
		limitOptions: [...new Set([...widgetListLimits, draft.limit])]
			.sort((a, b) => a - b)
			.map((value) => ({ value, label: String(value) })),
		statusOptions: kind.statuses.length > 0 ? [anyOption, ...kind.statuses] : [],
		usageOptions: kind.filters.includes('inUse') ? [anyOption, ...widgetUsageOptions] : [],
		filtersUpdates: kind.filters.includes('updates'),
		agents,
		resources,
		resourceTitle: draft.resourceKind === 'projects' ? 'Project' : 'Container',
		search,
		setSearch,
		setType: (type: CustomWidgetType) => {
			setSearch('');
			setEdited(draftForType(draft, type));
		},
		setTitle: (title: string) => setEdited({ ...draft, title }),
		setKind,
		setDisplay: (display: WidgetDraft['display']) => setEdited({ ...draft, display }),
		setLimit: (limit: number) => setEdited({ ...draft, limit }),
		setQuerySearch: (value: string) => setEdited({ ...draft, search: value }),
		setFilter,
		selectAllAgents: () => setEdited({ ...draft, environmentIds: [] }),
		selectAgent: (agentID: string) => setEdited(draftWithEnvironment(draft, agentID)),
		selectResource: ({ id: resourceId, name }: WidgetResourceOption) =>
			setEdited({ ...draft, resourceId, targetName: name }),
		save: () => {
			const agent = agents.find((entry) => entry.id === draft.environmentIds[0]);
			layout.saveWidget(
				draft.type === 'environment' ? { ...draft, targetName: agent?.name ?? '' } : draft,
				existing?.id
			);
			leave();
		},
		remove: () => {
			if (!existing) return;
			presentDeleteConfirmation({
				title: 'Delete Widget?',
				actions: [
					{
						title: 'Delete',
						action: () => {
							layout.deleteWidget(existing.id);
							leave();
						}
					}
				]
			});
		},
		cancel: () => router.back()
	};
}

export type DashboardWidgetFormModel = ReturnType<typeof useDashboardWidgetForm>;
