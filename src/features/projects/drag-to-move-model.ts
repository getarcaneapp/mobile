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
	rowsHeight: number;
	page: number;
	pageCount: number;
};

export const previousPageID = 'page:previous';
export const nextPageID = 'page:next';
export const pageTurnDelayMs = 700;

export const dropPanel = {
	margin: 16,
	padding: 16,
	gap: 8,
	titleHeight: 24,
	titleGap: 12,
	maximumWidth: 840
} as const;

const minimumTileWidth = 168;
const minimumNarrowTileWidth = 120;
const comfortableTileHeight = 56;
const compactTileHeight = 44;
const maximumPanelShare = 0.7;
const smallPanelHeight = 320;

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

export function pageTurn(hoveredID: string | undefined): -1 | 0 | 1 {
	if (hoveredID === previousPageID) return -1;
	return hoveredID === nextPageID ? 1 : 0;
}

export function turnedPage(page: number, turn: number, pageCount: number): number {
	const last = Math.max(pageCount - 1, 0);
	return Math.max(Math.min(Math.min(page, last) + turn, last), 0);
}

export function dropPanelLayout(args: {
	ids: readonly string[];
	width: number;
	height: number;
	edge: DropEdge;
	page?: number;
	insets?: { top: number; bottom: number };
}): DropPanelLayout {
	const { ids, edge } = args;
	const { margin, padding, gap, titleHeight, titleGap, maximumWidth } = dropPanel;
	const top = args.insets?.top ?? 0;
	const bottom = args.insets?.bottom ?? 0;
	const width = Math.max(Math.min(args.width - margin * 2, maximumWidth), 0);
	const tilesWidth = Math.max(width - padding * 2, 0);
	const columnsOf = (tileWidth: number) => Math.floor((tilesWidth + gap) / (tileWidth + gap));
	const fitting = Math.max(
		columnsOf(minimumTileWidth),
		Math.min(columnsOf(minimumNarrowTileWidth), 2),
		1
	);
	const columns = Math.max(Math.min(fitting, ids.length), 1);
	const chrome = padding * 2 + titleHeight + titleGap;
	const heightOf = (rows: number, tileHeight: number) => rows * (tileHeight + gap) - gap;
	const available = Math.max(args.height - top - bottom - margin * 2, 0);
	const limit = Math.max(available * maximumPanelShare, Math.min(available, smallPanelHeight));

	const neededRows = Math.ceil(ids.length / columns);
	const isComfortable = chrome + heightOf(neededRows, comfortableTileHeight) <= available / 2;
	const tileHeight = isComfortable ? comfortableTileHeight : compactTileHeight;
	const fittingRows = Math.floor((limit - chrome + gap) / (tileHeight + gap));
	const isPaged = neededRows > fittingRows;
	const pageRows = isPaged ? Math.max(fittingRows - 1, 1) : neededRows;
	const pageSize = pageRows * columns;
	const pageCount = isPaged ? Math.ceil(ids.length / pageSize) : 1;
	const page = turnedPage(args.page ?? 0, 0, pageCount);

	const height = chrome + heightOf(isPaged ? pageRows + 1 : pageRows, tileHeight);
	const panel = {
		x: (args.width - width) / 2,
		y: edge === 'top' ? top + margin : args.height - bottom - margin - height,
		width,
		height
	};
	const tileFrame = (id: string, column: number, row: number, count: number): DropTile => {
		const tileWidth = (tilesWidth - gap * (count - 1)) / count;
		return {
			id,
			x: panel.x + padding + column * (tileWidth + gap),
			y: panel.y + padding + titleHeight + titleGap + row * (tileHeight + gap),
			width: tileWidth,
			height: tileHeight
		};
	};
	const visible = ids.slice(page * pageSize, (page + 1) * pageSize);
	const rows = Array.from({ length: Math.ceil(visible.length / columns) }, (_, row) =>
		visible.slice(row * columns, (row + 1) * columns)
	);
	const tiles = rows.flatMap((row, rowIndex) =>
		row.map((id, column) => tileFrame(id, column, rowIndex, columns))
	);
	if (page > 0) tiles.push(tileFrame(previousPageID, 0, pageRows, 2));
	if (page < pageCount - 1) tiles.push(tileFrame(nextPageID, 1, pageRows, 2));
	return {
		panel,
		rows,
		tiles,
		tileHeight,
		rowsHeight: heightOf(pageRows, tileHeight),
		page,
		pageCount
	};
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
