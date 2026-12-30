import { create } from 'zustand';

import type { EnvironmentItem } from '@/stores/environment-paged-list';
import type { ProjectDetails } from '@/sdk/models/project/Project';

import type { DropEdge } from './drag-to-move-model';

export type ProjectDrag = {
	listKey: string;
	item: EnvironmentItem<ProjectDetails>;
	edge: DropEdge;
};

type DragToMoveState = {
	drag?: ProjectDrag;
	hoveredID?: string;
	begin: (drag: ProjectDrag) => void;
	hover: (targetID: string | undefined) => void;
	end: (listKey: string, itemID?: string) => void;
};

export const useDragToMoveStore = create<DragToMoveState>((set) => ({
	begin: (drag) => set({ drag, hoveredID: undefined }),
	hover: (hoveredID) =>
		set((state) => (state.drag && state.hoveredID !== hoveredID ? { hoveredID } : state)),
	end: (listKey, itemID) =>
		set((state) =>
			state.drag?.listKey === listKey && (itemID === undefined || state.drag.item.id === itemID)
				? { drag: undefined, hoveredID: undefined }
				: state
		)
}));
