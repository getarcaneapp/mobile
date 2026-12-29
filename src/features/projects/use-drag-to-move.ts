import * as Haptics from 'expo-haptics';
import { useEffect, type Dispatch, type SetStateAction } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { usePermissionCheck } from '@/core/auth/permissions';
import { useStoredBool } from '@/core/storage';
import { useIsTabletLayout } from '@/features/navigation/use-navigation-layout';
import { useClientManager } from '@/stores/client-manager';
import { environmentDisplayName, useEnvironmentsStore } from '@/stores/environments-store';

import {
	canMoveBetweenAgents,
	dragToMovePreferenceKey,
	droppedTarget,
	pageTurn,
	pageTurnDelayMs,
	turnedPage,
	type DropEdge
} from './drag-to-move-model';
import { useDragToMoveStore } from './drag-to-move-store';
import { projectTransferTargets } from './project-transfer-model';
import { useProjectTransferSupport } from './project-transfer-support';
import { useOpenProjectTransfer } from './use-open-project-transfer';
import type { ProjectItem } from './use-projects-list';

export type DropTarget = { id: string; name: string };

export function useDragToMoveAvailable(): boolean {
	const isTablet = useIsTabletLayout();
	const isV3 = useClientManager((s) => s.apiGeneration === 'v3');
	const serverURL = useClientManager((s) => s.serverURL);
	const unsupported = useProjectTransferSupport((s) => Boolean(s.unsupportedServers[serverURL]));
	const can = usePermissionCheck();
	const hasAgents = useEnvironmentsStore((s) => canMoveBetweenAgents(s.environments, can));
	return isTablet && isV3 && !unsupported && hasAgents;
}

export function useCanDragProject(enabled: boolean, environmentID: string): boolean {
	const can = usePermissionCheck();
	return useEnvironmentsStore(
		(s) => enabled && projectTransferTargets(s.enabledEnvironments(), environmentID, can).length > 0
	);
}

export function useDropTargets(environmentID: string | undefined): DropTarget[] {
	const can = usePermissionCheck();
	const environments = useEnvironmentsStore(
		useShallow((s) =>
			environmentID === undefined
				? []
				: projectTransferTargets(s.enabledEnvironments(), environmentID, can)
		)
	);
	return environments.map((environment) => ({
		id: environment.id,
		name: environmentDisplayName(environment)
	}));
}

export function useDropPanelPaging(
	pageCount: number,
	setPage: Dispatch<SetStateAction<number>>
): void {
	const turn = useDragToMoveStore((s) => pageTurn(s.hoveredID));
	useEffect(() => {
		if (turn === 0) return undefined;
		const timer = setInterval(
			() => setPage((page) => turnedPage(page, turn, pageCount)),
			pageTurnDelayMs
		);
		return () => clearInterval(timer);
	}, [turn, pageCount, setPage]);
}

export function useDragToMove(listKey: string) {
	const available = useDragToMoveAvailable();
	const [isOn] = useStoredBool(dragToMovePreferenceKey, false);
	const enabled = available && isOn;
	const can = usePermissionCheck();
	const openTransfer = useOpenProjectTransfer();
	const begin = useDragToMoveStore((s) => s.begin);
	const hover = useDragToMoveStore((s) => s.hover);
	const end = useDragToMoveStore((s) => s.end);

	useEffect(() => {
		if (enabled) return () => end(listKey);
		return undefined;
	}, [enabled, listKey, end]);

	return {
		listKey,
		enabled,
		lift: () => {
			void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
		},
		begin: (item: ProjectItem, edge: DropEdge) => begin({ listKey, item, edge }),
		hover: (targetID: string | undefined) => {
			hover(targetID);
			if (targetID !== undefined) void Haptics.selectionAsync().catch(() => {});
		},
		drop: (targetID: string | undefined) => {
			const drag = useDragToMoveStore.getState().drag;
			end(listKey);
			if (drag?.listKey !== listKey) return;
			const { environmentID, value } = drag.item;
			const target = droppedTarget(
				projectTransferTargets(
					useEnvironmentsStore.getState().enabledEnvironments(),
					environmentID,
					can
				),
				targetID
			);
			if (!target) return;
			void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
			openTransfer(environmentID, value, { mode: 'move', targetEnvironmentID: target.id });
		},
		cancel: (itemID?: string) => end(listKey, itemID)
	};
}

export type DragToMoveModel = ReturnType<typeof useDragToMove>;
