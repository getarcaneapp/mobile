import {
	transferTargetPermissions,
	type PermissionCheck,
	type TransferEnvironment
} from './project-transfer-model';

export const dragToMovePreferenceKey = 'arcane.preview.dragToMove';

export type DropEdge = 'top' | 'bottom';
export type DropFrame = { x: number; y: number; width: number; height: number };
export type DropTile = DropFrame & { id: string };
export type DropPanelLayout = {
	panel: DropFrame;
	rows: string[][];
	tiles: DropTile[];
	tileHeight: number;
};

export const dropPanel = {
	margin: 16,
	padding: 16,
	gap: 8,
	titleHeight: 24,
	titleGap: 12,
	maximumWidth: 840
} as const;

const minimumTileWidth = 168;
const comfortableTileHeight = 56;
const compactTileHeight = 44;

export function canMoveBetweenAgents(
	environments: readonly TransferEnvironment[],
	can: PermissionCheck
): boolean {
	const enabled = environments.filter((environment) => environment.enabled);
	return (
		enabled.length > 1 &&
		enabled.some((target) => transferTargetPermissions.every((perm) => can(perm, target.id)))
	);
}

export function dropPanelTitle(
	targets: readonly { id: string; name: string }[],
	hoveredID: string | undefined
): string {
	const target = droppedTarget(targets, hoveredID);
	return target ? `Move to ${target.name}` : 'Move to';
}

export function dropPanelEdge(position: number, height: number): DropEdge {
	return position > height / 2 ? 'top' : 'bottom';
}

export function dropPanelLayout(args: {
	ids: readonly string[];
	width: number;
	height: number;
	edge: DropEdge;
	insets?: { top: number; bottom: number };
}): DropPanelLayout {
	const { ids, edge } = args;
	const { margin, padding, gap, titleHeight, titleGap, maximumWidth } = dropPanel;
	const top = args.insets?.top ?? 0;
	const bottom = args.insets?.bottom ?? 0;
	const width = Math.max(Math.min(args.width - margin * 2, maximumWidth), 0);
	const tilesWidth = Math.max(width - padding * 2, 0);
	const fitting = Math.max(Math.floor((tilesWidth + gap) / (minimumTileWidth + gap)), 1);
	const columns = Math.max(Math.min(fitting, ids.length), 1);
	const rowCount = Math.ceil(ids.length / columns);
	const heightFor = (tileHeight: number) =>
		padding * 2 + titleHeight + titleGap + rowCount * (tileHeight + gap) - gap;
	const available = args.height - top - bottom - margin * 2;
	const tileHeight =
		heightFor(comfortableTileHeight) <= available / 2 ? comfortableTileHeight : compactTileHeight;
	const height = heightFor(tileHeight);
	const panel = {
		x: (args.width - width) / 2,
		y: edge === 'top' ? top + margin : args.height - bottom - margin - height,
		width,
		height
	};
	const tileWidth = (tilesWidth - gap * (columns - 1)) / columns;
	const rows: string[][] = [];
	const tiles = ids.map((id, index) => {
		const column = index % columns;
		const row = Math.floor(index / columns);
		(rows[row] ??= []).push(id);
		return {
			id,
			x: panel.x + padding + column * (tileWidth + gap),
			y: panel.y + padding + titleHeight + titleGap + row * (tileHeight + gap),
			width: tileWidth,
			height: tileHeight
		};
	});
	return { panel, rows, tiles, tileHeight };
}

export function dropTileAt(tiles: readonly DropTile[], x: number, y: number): string | undefined {
	'worklet';
	const reach = 4;
	for (const tile of tiles) {
		if (
			x >= tile.x - reach &&
			x <= tile.x + tile.width + reach &&
			y >= tile.y - reach &&
			y <= tile.y + tile.height + reach
		) {
			return tile.id;
		}
	}
	return undefined;
}

export function droppedTarget<Target extends { id: string }>(
	targets: readonly Target[],
	targetID: string | undefined
): Target | undefined {
	return targetID === undefined ? undefined : targets.find((target) => target.id === targetID);
}
