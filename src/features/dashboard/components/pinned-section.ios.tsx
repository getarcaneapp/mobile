import {
	Button,
	Circle,
	ContextMenu,
	Divider,
	HStack,
	ProgressView,
	Spacer,
	Text,
	VStack,
	ZStack
} from '@expo/ui/swift-ui';
import { Image } from '@/ui/components/swiftui-image';
import {
	accessibilityAddTraits,
	accessibilityElement,
	accessibilityHidden,
	accessibilityHint,
	accessibilityLabel,
	buttonStyle,
	contentShape,
	controlSize,
	disabled,
	font,
	foregroundStyle,
	frame,
	lineLimit,
	offset,
	padding,
	shapes,
	strokeBorder,
	tint
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';

import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { systemColors, withOpacity } from '@/theme/colors';
import { groupedHex, useIsDark } from '@/ui/components/accessibility';
import { DestructiveLabel } from '@/ui/components/labels';
import { RowIcon } from '@/ui/components/row-icon';
import { cardRowLinkStyle } from '@/ui/components/swiftui-motion';
import { GlassCardBackground, glassEffectCompat } from '@/ui/components/swiftui-surfaces';

import { PinnedItem, useDashboardPinned, type DashboardPinnedItem } from '../use-dashboard-pinned';
import { DashboardRowChevron, DashboardSectionTitle } from './dashboard-parts';

export function DashboardPinnedSection({
	refreshToken,
	onOpenContainer,
	onOpenProject
}: {
	refreshToken: number;
	onOpenContainer: (container: ContainerSummary) => void;
	onOpenProject: (project: ProjectDetails) => void;
}) {
	const {
		items,
		isLoading,
		runningID,
		runAction,
		canRunPrimaryAction,
		quickActionsFor,
		runQuickAction
	} = useDashboardPinned(refreshToken);
	const isDark = useIsDark();

	const open = (item: DashboardPinnedItem) =>
		item.kind === 'container' ? onOpenContainer(item.container) : onOpenProject(item.project);

	return (
		<VStack alignment="leading" spacing={12}>
			<HStack alignment="firstTextBaseline">
				<DashboardSectionTitle title="Pinned" />
				<Spacer />
				{isLoading && items.length > 0 ? <ProgressView modifiers={[controlSize('small')]} /> : null}
			</HStack>
			<GlassCardBackground key={`pinned.rows.${items.length}`}>
				<VStack spacing={0}>
					{items.length === 0 ? (
						<HStack
							spacing={10}
							modifiers={[
								padding({ all: 16 }),
								frame({ maxWidth: Infinity, alignment: 'leading' })
							]}
						>
							{isLoading ? <ProgressView modifiers={[controlSize('small')]} /> : null}
							<Text
								modifiers={[
									font({ textStyle: 'subheadline' }),
									foregroundStyle({ type: 'hierarchical', style: 'secondary' })
								]}
							>
								{isLoading
									? 'Loading pinned items…'
									: 'Pinned items are unavailable in this agent.'}
							</Text>
						</HStack>
					) : (
						items.map((item, index) => {
							const id = PinnedItem.id(item);
							const title = PinnedItem.title(item);
							const status = PinnedItem.status(item);
							const statusTint = PinnedItem.statusTint(item);
							const actions = quickActionsFor(item);
							const canRunPrimary = canRunPrimaryAction(item);
							return (
								<VStack key={id} spacing={0}>
									<ContextMenu>
										<ContextMenu.Trigger>
											<HStack spacing={8} modifiers={[padding({ horizontal: 16, vertical: 10 })]}>
												<Button
													onPress={() => open(item)}
													modifiers={[
														cardRowLinkStyle(),
														accessibilityHint('Hold for quick actions.')
													]}
												>
													<HStack
														spacing={12}
														modifiers={[
															frame({ maxWidth: Infinity, alignment: 'leading' }),
															contentShape(shapes.rectangle()),
															accessibilityElement('ignore'),
															accessibilityLabel(`${title}: ${status}`),
															accessibilityAddTraits(['isButton'])
														]}
													>
														<ZStack
															alignment="bottomTrailing"
															modifiers={[accessibilityHidden(true)]}
														>
															<RowIcon
																systemImage={PinnedItem.icon(item)}
																tint={PinnedItem.tint(item)}
																size={30}
															/>
															<Circle
																modifiers={[
																	foregroundStyle(statusTint ?? withOpacity('#8E8E93', 0.5)),
																	frame({ width: 9, height: 9 }),
																	strokeBorder({
																		color:
																			groupedHex[isDark ? 'dark' : 'light']
																				.secondarySystemGroupedBackground,
																		style: { lineWidth: 1.5 },
																		shape: 'circle'
																	}),
																	offset({ x: 2, y: 2 })
																]}
															/>
														</ZStack>
														<VStack alignment="leading" spacing={3}>
															<Text
																modifiers={[
																	font({ textStyle: 'subheadline', weight: 'medium' }),
																	foregroundStyle({ type: 'hierarchical', style: 'primary' }),
																	lineLimit(1)
																]}
															>
																{title}
															</Text>
															<Text
																modifiers={[
																	font({ textStyle: 'caption' }),
																	foregroundStyle({ type: 'hierarchical', style: 'secondary' }),
																	lineLimit(1)
																]}
															>
																{status}
															</Text>
														</VStack>
														<Spacer minLength={8} />
														<DashboardRowChevron />
													</HStack>
												</Button>
												{canRunPrimary ? (
													<Button
														onPress={() => void runAction(item)}
														modifiers={[
															buttonStyle('borderless'),
															glassEffectCompat({ interactive: true, shape: 'circle' }),
															disabled(runningID !== undefined),
															accessibilityLabel(`${PinnedItem.actionTitle(item)}: ${title}`)
														]}
													>
														<ZStack
															modifiers={[
																frame({ width: 32, height: 32 }),
																contentShape(shapes.circle())
															]}
														>
															{runningID === id ? (
																<ProgressView modifiers={[controlSize('small')]} />
															) : (
																<Image
																	systemName={PinnedItem.actionSystemImage(item) as SFSymbol}
																	modifiers={[
																		font({ size: 14, weight: 'semibold' }),
																		foregroundStyle(PinnedItem.actionTint(item))
																	]}
																/>
															)}
														</ZStack>
													</Button>
												) : null}
											</HStack>
										</ContextMenu.Trigger>
										<ContextMenu.Items>
											{actions.map((action) => {
												const isDisabled =
													runningID !== undefined &&
													action.kind !== 'open' &&
													action.kind !== 'logs';
												return action.destructive ? (
													<Button
														key={action.kind}
														role="destructive"
														onPress={() => runQuickAction(item, action.kind, open)}
														modifiers={[tint(systemColors.red), disabled(isDisabled)]}
													>
														<DestructiveLabel
															text={action.title}
															systemImage={action.systemImage}
														/>
													</Button>
												) : (
													<Button
														key={action.kind}
														label={action.title}
														systemImage={action.systemImage as SFSymbol}
														onPress={() => runQuickAction(item, action.kind, open)}
														modifiers={[disabled(isDisabled)]}
													/>
												);
											})}
										</ContextMenu.Items>
									</ContextMenu>
									{index < items.length - 1 ? (
										<Divider modifiers={[padding({ leading: 58 })]} />
									) : null}
								</VStack>
							);
						})
					)}
				</VStack>
			</GlassCardBackground>
		</VStack>
	);
}
