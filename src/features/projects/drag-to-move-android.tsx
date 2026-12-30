import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
	FadeIn,
	FadeOut,
	measure,
	ReduceMotion,
	useAnimatedRef,
	useAnimatedStyle,
	useSharedValue,
	withTiming
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { LongPressMenu, type RowMenuItem } from '@/features/containers/long-press-menu';
import { useNavigationLayout } from '@/features/navigation/use-navigation-layout';
import { useAccentColor } from '@/theme/accent';
import { colors, systemColors, withOpacity } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { useIsDark } from '@/ui/components/accessibility';
import { CachedAsyncImage } from '@/ui/components/cached-async-image';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';
import { Icon } from '@/ui/Icon';

import {
	dropPanel,
	dropPanelEdge,
	dropPanelLayout,
	dropPanelTitle,
	dropTileAt,
	nextPageID,
	previousPageID,
	type DropTile
} from './drag-to-move-model';
import { useDragToMoveStore, type ProjectDrag } from './drag-to-move-store';
import { projectDisplayName, projectThemedIconUrl } from './project-model';
import {
	useDropPanelPaging,
	useDropTargets,
	type DragToMoveModel,
	type DropTarget
} from './use-drag-to-move';
import type { ProjectItem } from './use-projects-list';

const previousPage: DropTarget = { id: previousPageID, name: 'Previous' };
const nextPage: DropTarget = { id: nextPageID, name: 'Next' };
const liftDelayMs = 320;
const movingDistance = 10;
const tileRadius = Radius.concentric(Radius.hero, dropPanel.padding);

export function useRowDrag() {
	const surface = useAnimatedRef<View>();
	const liftedID = useSharedValue<string | undefined>(undefined);
	const hoveredID = useSharedValue<string | undefined>(undefined);
	const isMoving = useSharedValue(false);
	const tiles = useSharedValue<DropTile[]>([]);
	const x = useSharedValue(0);
	const y = useSharedValue(0);
	return { surface, liftedID, hoveredID, isMoving, tiles, x, y };
}

export type RowDrag = ReturnType<typeof useRowDrag>;

export function DraggableProjectRow({
	drag,
	rowDrag,
	item,
	items,
	onPress,
	style,
	children
}: {
	drag: DragToMoveModel;
	rowDrag: RowDrag;
	item: ProjectItem;
	items: RowMenuItem[];
	onPress: () => void;
	style: { paddingHorizontal: number; paddingVertical: number };
	children: ReactNode;
}) {
	const [openCount, setOpenCount] = useState(0);
	const { surface, liftedID, hoveredID, isMoving, tiles, x, y } = rowDrag;
	const { listKey } = drag;
	const itemID = item.id;

	useEffect(() => () => useDragToMoveStore.getState().end(listKey, itemID), [listKey, itemID]);

	const lift = () => drag.lift();
	const begin = (position: number, height: number) =>
		drag.begin(item, dropPanelEdge(position, height));
	const hover = (targetID: string | undefined) => drag.hover(targetID);
	const drop = (targetID: string | undefined) => drag.drop(targetID);
	const openMenu = () => setOpenCount((count) => count + 1);

	const pan = Gesture.Pan()
		.activateAfterLongPress(liftDelayMs)
		.maxPointers(1)
		.onStart(() => {
			liftedID.set(itemID);
			hoveredID.set(undefined);
			isMoving.set(false);
			scheduleOnRN(lift);
		})
		.onUpdate((event) => {
			if (liftedID.get() !== itemID) return;
			const frame = measure(surface);
			if (!frame) return;
			const nextX = event.absoluteX - frame.pageX;
			const nextY = event.absoluteY - frame.pageY;
			x.set(nextX);
			y.set(nextY);
			if (!isMoving.get()) {
				if (Math.hypot(event.translationX, event.translationY) < movingDistance) return;
				isMoving.set(true);
				scheduleOnRN(begin, nextY, frame.height);
				return;
			}
			const next = dropTileAt(tiles.get(), nextX, nextY);
			if (next === hoveredID.get()) return;
			hoveredID.set(next);
			scheduleOnRN(hover, next);
		})
		.onEnd((_event, success) => {
			if (liftedID.get() !== itemID) return;
			if (isMoving.get()) scheduleOnRN(drop, success ? hoveredID.get() : undefined);
			else if (success) scheduleOnRN(openMenu);
			liftedID.set(undefined);
			hoveredID.set(undefined);
			isMoving.set(false);
		});

	const liftedStyle = useAnimatedStyle(() => ({
		opacity: withTiming(liftedID.get() === itemID ? 0.5 : 1, {
			duration: Motion.earlyFade.duration
		})
	}));

	return (
		<GestureDetector gesture={pan}>
			<Animated.View collapsable={false} style={liftedStyle}>
				<LongPressMenu
					items={items}
					title={projectDisplayName(item.value)}
					onPress={onPress}
					openCount={openCount}
					style={style}
				>
					{children}
				</LongPressMenu>
			</Animated.View>
		</GestureDetector>
	);
}

function Tile({ target, icon, tile }: { target: DropTarget; icon: string; tile: DropTile }) {
	const accent = useAccentColor();
	const isHovered = useDragToMoveStore((s) => s.hoveredID === target.id);
	return (
		<View
			style={{
				position: 'absolute',
				left: tile.x,
				top: tile.y,
				width: tile.width,
				height: tile.height,
				flexDirection: 'row',
				alignItems: 'center',
				gap: 8,
				paddingHorizontal: 12,
				borderRadius: tileRadius,
				borderWidth: 2,
				borderColor: isHovered ? accent : 'transparent',
				backgroundColor: withOpacity(accent, isHovered ? 0.4 : 0.14)
			}}
		>
			<Icon name={icon} size={20} color={isHovered ? colors.label : accent} />
			<Text
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.75}
				ellipsizeMode="middle"
				style={[m3Type.labelLarge, { flex: 1, color: colors.label }]}
			>
				{target.name}
			</Text>
		</View>
	);
}

function DraggedProject({ drag, rowDrag }: { drag: ProjectDrag; rowDrag: RowDrag }) {
	const isDark = useIsDark();
	const { x, y } = rowDrag;
	const project = drag.item.value;
	const position = useAnimatedStyle(() => ({
		transform: [{ translateX: x.get() - 40 }, { translateY: y.get() - 38 }]
	}));
	return (
		<Animated.View
			style={[
				{
					position: 'absolute',
					left: 0,
					top: 0,
					maxWidth: 320,
					flexDirection: 'row',
					alignItems: 'center',
					gap: 12,
					paddingLeft: 10,
					paddingRight: 18,
					paddingVertical: 8,
					borderRadius: Radius.standard,
					borderWidth: StyleSheet.hairlineWidth,
					borderColor: m3.outline,
					backgroundColor: m3.surfaceContainerHighest,
					elevation: 8
				},
				position
			]}
		>
			<CachedAsyncImage
				url={projectThemedIconUrl(project, isDark)}
				size={36}
				tiled
				fallback={<RowIcon systemImage="folder.fill" tint={systemColors.indigo} />}
			/>
			<Text numberOfLines={1} style={[m3Type.bodyLarge, { flexShrink: 1, color: colors.label }]}>
				{projectDisplayName(project)}
			</Text>
		</Animated.View>
	);
}

function PanelTitle({ targets }: { targets: DropTarget[] }) {
	const title = useDragToMoveStore((s) => dropPanelTitle(targets, s.hoveredID));
	return (
		<Text
			numberOfLines={1}
			style={[m3Type.titleMedium, { height: dropPanel.titleHeight, color: colors.label }]}
		>
			{title}
		</Text>
	);
}

function Panel({
	drag,
	rowDrag,
	size
}: {
	drag: ProjectDrag;
	rowDrag: RowDrag;
	size: { width: number; height: number };
}) {
	const insets = useSafeAreaInsets();
	const showsTabBar = useNavigationLayout() === 'tabBar';
	const targets = useDropTargets(drag.item.environmentID);
	const [requestedPage, setPage] = useState(0);
	const layout = dropPanelLayout({
		ids: targets.map((target) => target.id),
		width: size.width,
		height: size.height,
		edge: drag.edge,
		page: requestedPage,
		insets: { top: 0, bottom: showsTabBar ? 0 : insets.bottom }
	});
	useDropPanelPaging(layout.pageCount, setPage);
	const byID = new Map(targets.map((target) => [target.id, target]));
	const { tiles } = rowDrag;
	const layoutTiles = layout.tiles;
	useEffect(() => {
		tiles.set(layoutTiles);
		return () => tiles.set([]);
	}, [tiles, layoutTiles]);
	const { panel } = layout;

	return (
		<>
			{targets.length > 0 ? (
				<Animated.View
					entering={FadeIn.duration(Motion.state.duration).reduceMotion(ReduceMotion.System)}
					exiting={FadeOut.duration(Motion.earlyFade.duration).reduceMotion(ReduceMotion.System)}
					style={StyleSheet.absoluteFill}
				>
					<View
						style={{
							position: 'absolute',
							left: panel.x,
							top: panel.y,
							width: panel.width,
							height: panel.height,
							padding: dropPanel.padding,
							borderRadius: Radius.hero,
							borderWidth: StyleSheet.hairlineWidth,
							borderColor: m3.outline,
							backgroundColor: m3.surfaceContainerHigh,
							elevation: 6
						}}
					>
						<PanelTitle targets={targets} />
					</View>
					<View style={[StyleSheet.absoluteFill, { elevation: 7 }]}>
						{layoutTiles.map((tile) => {
							if (tile.id === previousPageID)
								return <Tile key={tile.id} target={previousPage} icon="chevron.left" tile={tile} />;
							if (tile.id === nextPageID)
								return <Tile key={tile.id} target={nextPage} icon="chevron.right" tile={tile} />;
							const target = byID.get(tile.id);
							return target ? (
								<Tile key={tile.id} target={target} icon="server.rack" tile={tile} />
							) : null;
						})}
					</View>
				</Animated.View>
			) : null}
			<DraggedProject drag={drag} rowDrag={rowDrag} />
		</>
	);
}

function Surface({
	ref,
	listKey,
	rowDrag
}: {
	ref: RowDrag['surface'];
	listKey: string;
	rowDrag: RowDrag;
}) {
	const drag = useDragToMoveStore((s) => (s.drag?.listKey === listKey ? s.drag : undefined));
	const [size, setSize] = useState({ width: 0, height: 0 });
	const onLayout = (event: LayoutChangeEvent) => {
		const { width, height } = event.nativeEvent.layout;
		if (width !== size.width || height !== size.height) setSize({ width, height });
	};
	return (
		<Animated.View
			ref={ref}
			collapsable={false}
			pointerEvents="none"
			importantForAccessibility="no-hide-descendants"
			onLayout={onLayout}
			style={StyleSheet.absoluteFill}
		>
			{drag && size.width > 0 ? <Panel drag={drag} rowDrag={rowDrag} size={size} /> : null}
		</Animated.View>
	);
}

export function DragToMoveSurface({ listKey, rowDrag }: { listKey: string; rowDrag: RowDrag }) {
	const { surface } = rowDrag;
	return <Surface ref={surface} listKey={listKey} rowDrag={rowDrag} />;
}
