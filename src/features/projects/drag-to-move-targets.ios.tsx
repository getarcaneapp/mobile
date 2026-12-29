import { HStack, Overlay, RoundedRectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
	accessibilityHidden,
	background,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	padding,
	scaleEffect,
	shapes,
	strokeBorder,
	truncationMode
} from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ReduceMotion } from 'react-native-reanimated';

import { useContentPaneWidth } from '@/features/navigation/use-navigation-layout';
import { useAccentColor } from '@/theme/accent';
import { withOpacity } from '@/theme/colors';
import { Motion, Radius } from '@/theme/tokens';
import { useReduceMotion } from '@/ui/components/accessibility';
import { Image } from '@/ui/components/swiftui-image';
import { motionAwareAnimation } from '@/ui/components/swiftui-motion';
import { glassEffectCompat } from '@/ui/components/swiftui-surfaces';
import { Host } from '@/ui/host';

import {
	moveDragSession,
	moveDropTarget,
	type MoveDragEvent
} from '../../../modules/arcane-swiftui-extras';
import { dropPanel, dropPanelLayout, dropPanelTitle } from './drag-to-move-model';
import { useDragToMoveStore, type ProjectDrag } from './drag-to-move-store';
import { useDropTargets, type DropTarget } from './use-drag-to-move';

const tileRadius = Radius.concentric(Radius.hero, dropPanel.padding);

function Tile({
	listKey,
	target,
	height
}: {
	listKey: string;
	target: DropTarget;
	height: number;
}) {
	const accent = useAccentColor();
	const reduceMotion = useReduceMotion();
	const isHovered = useDragToMoveStore((s) => s.hoveredID === target.id);
	return (
		<Overlay
			modifiers={[
				scaleEffect(isHovered && !reduceMotion ? 1.03 : 1),
				...motionAwareAnimation(Motion.press, isHovered, reduceMotion)
			]}
		>
			<HStack
				spacing={10}
				modifiers={[
					padding({ horizontal: 14 }),
					frame({ maxWidth: Infinity, minHeight: height, maxHeight: height }),
					background(
						withOpacity(accent, isHovered ? 0.4 : 0.14),
						shapes.roundedRectangle({ cornerRadius: tileRadius, roundedCornerStyle: 'continuous' })
					),
					moveDropTarget(listKey, target.id)
				]}
			>
				<Image
					systemName="server.rack"
					modifiers={[
						font({ textStyle: 'body' }),
						foregroundStyle(isHovered ? { type: 'hierarchical', style: 'primary' } : accent),
						accessibilityHidden(true)
					]}
				/>
				<Text
					modifiers={[
						font({ textStyle: 'body', weight: 'medium' }),
						lineLimit(1),
						truncationMode('middle')
					]}
				>
					{target.name}
				</Text>
				<Spacer minLength={0} />
			</HStack>
			{isHovered ? (
				<Overlay.Content>
					<RoundedRectangle
						cornerRadius={tileRadius}
						modifiers={[
							foregroundStyle('#00000000'),
							strokeBorder({
								color: accent,
								style: { lineWidth: 2 },
								shape: 'roundedRectangle',
								cornerRadius: tileRadius
							})
						]}
					/>
				</Overlay.Content>
			) : null}
		</Overlay>
	);
}

function PanelTitle({ targets }: { targets: DropTarget[] }) {
	const title = useDragToMoveStore((s) => dropPanelTitle(targets, s.hoveredID));
	return (
		<Text modifiers={[font({ textStyle: 'headline' }), lineLimit(1), truncationMode('middle')]}>
			{title}
		</Text>
	);
}

function Panel({ drag }: { drag: ProjectDrag }) {
	const targets = useDropTargets(drag.item.environmentID);
	const width = useContentPaneWidth();
	const { height } = useWindowDimensions();
	if (targets.length === 0) return null;
	const layout = dropPanelLayout({
		ids: targets.map((target) => target.id),
		width,
		height,
		edge: drag.edge
	});
	const byID = new Map(targets.map((target) => [target.id, target]));
	const columns = layout.rows[0]?.length ?? 1;
	return (
		<Animated.View
			entering={FadeIn.duration(Motion.state.duration).reduceMotion(ReduceMotion.System)}
			exiting={FadeOut.duration(Motion.earlyFade.duration).reduceMotion(ReduceMotion.System)}
			style={StyleSheet.absoluteFill}
		>
			<Host style={{ flex: 1 }}>
				<VStack
					modifiers={[
						padding({ all: dropPanel.margin }),
						frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: drag.edge })
					]}
				>
					<VStack
						alignment="leading"
						spacing={dropPanel.titleGap}
						modifiers={[
							padding({ all: dropPanel.padding }),
							frame({ maxWidth: layout.panel.width }),
							glassEffectCompat({ shape: 'roundedRectangle', cornerRadius: Radius.hero })
						]}
					>
						<PanelTitle targets={targets} />
						<VStack spacing={dropPanel.gap}>
							{layout.rows.map((row) => (
								<HStack key={row.join()} spacing={dropPanel.gap}>
									{row.map((id) => {
										const target = byID.get(id);
										return target ? (
											<Tile
												key={id}
												listKey={drag.listKey}
												target={target}
												height={layout.tileHeight}
											/>
										) : null;
									})}
									{Array.from({ length: columns - row.length }, (_, index) => (
										<Spacer key={`empty-${index}`} modifiers={[frame({ maxWidth: Infinity })]} />
									))}
								</HStack>
							))}
						</VStack>
					</VStack>
				</VStack>
			</Host>
		</Animated.View>
	);
}

export function DragToMoveTargets({
	listKey,
	onEvent
}: {
	listKey: string;
	onEvent: (event: MoveDragEvent) => void;
}) {
	const drag = useDragToMoveStore((s) => (s.drag?.listKey === listKey ? s.drag : undefined));
	return (
		<>
			<View pointerEvents="none" style={{ position: 'absolute', width: 1, height: 1 }}>
				<Host style={{ flex: 1 }}>
					<Spacer modifiers={[moveDragSession(listKey, onEvent)]} />
				</Host>
			</View>
			{drag ? <Panel drag={drag} /> : null}
		</>
	);
}
