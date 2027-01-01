import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { LongPressMenu } from '@/features/containers/long-press-menu';
import type { ContainerSummary } from '@/sdk/models/container/ContainerSummary';
import type { ProjectDetails } from '@/sdk/models/project/Project';
import { colors, withOpacity } from '@/theme/colors';
import { Icon } from '@/ui/Icon';
import { m3 } from '@/ui/components/material-colors';
import { RowIcon } from '@/ui/components/row-icon';
import { m3Type } from '@/ui/components/type-scale';

import { DashboardWidget } from '../dashboard-widgets';
import { PinnedItem, useDashboardPinned, type DashboardPinnedItem } from '../use-dashboard-pinned';
import { DashboardRowChevron } from './dashboard-parts';
import { WidgetCard } from './widget-card';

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
	const open = (item: DashboardPinnedItem) =>
		item.kind === 'container' ? onOpenContainer(item.container) : onOpenProject(item.project);

	return (
		<WidgetCard
			appearance={DashboardWidget.info.pinned}
			accessory={
				isLoading && items.length > 0 ? (
					<ActivityIndicator size="small" color={m3.primary} />
				) : undefined
			}
		>
			<View style={items.length > 0 ? { marginHorizontal: -20, marginVertical: -6 } : undefined}>
				{items.length === 0 ? (
					<View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
						{isLoading ? <ActivityIndicator size="small" color={m3.primary} /> : null}
						<Text style={[m3Type.bodyMedium, { color: colors.secondaryLabel }]}>
							{isLoading ? 'Loading pinned items…' : 'Pinned items are unavailable in this agent.'}
						</Text>
					</View>
				) : (
					items.map((item, index) => {
						const id = PinnedItem.id(item);
						const title = PinnedItem.title(item);
						const status = PinnedItem.status(item);
						const statusTint = PinnedItem.statusTint(item);
						const actions = quickActionsFor(item);
						const canRunPrimary = canRunPrimaryAction(item);
						return (
							<View key={id}>
								<View
									style={{
										flexDirection: 'row',
										alignItems: 'center',
										gap: 8,
										paddingRight: canRunPrimary ? 20 : 0
									}}
								>
									<LongPressMenu
										items={actions.map((action) => ({
											id: action.kind,
											title: action.title,
											destructive: action.destructive,
											disabled:
												runningID !== undefined && action.kind !== 'open' && action.kind !== 'logs',
											onPress: () => runQuickAction(item, action.kind, open)
										}))}
										title={title}
										onPress={() => open(item)}
										accessibilityLabel={`${title}: ${status}`}
										style={{
											flex: 1,
											flexDirection: 'row',
											alignItems: 'center',
											gap: 12,
											paddingLeft: 20,
											paddingRight: canRunPrimary ? 0 : 20,
											paddingVertical: 10
										}}
									>
										<View>
											<RowIcon
												systemImage={PinnedItem.icon(item)}
												tint={PinnedItem.tint(item)}
												size={30}
											/>
											<View
												style={{
													position: 'absolute',
													right: -2,
													bottom: -2,
													width: 9,
													height: 9,
													borderRadius: 4.5,
													borderWidth: 1.5,
													borderColor: colors.secondarySystemGroupedBackground,
													backgroundColor: statusTint ?? withOpacity('#8E8E93', 0.5)
												}}
											/>
										</View>
										<View style={{ flex: 1, gap: 3 }}>
											<Text numberOfLines={1} style={[m3Type.titleSmall, { color: colors.label }]}>
												{title}
											</Text>
											<Text
												numberOfLines={1}
												style={[m3Type.bodySmall, { color: colors.secondaryLabel }]}
											>
												{status}
											</Text>
										</View>
										<DashboardRowChevron />
									</LongPressMenu>
									{canRunPrimary ? (
										<Pressable
											onPress={() => void runAction(item)}
											disabled={runningID !== undefined}
											hitSlop={4}
											accessibilityRole="button"
											accessibilityLabel={`${PinnedItem.actionTitle(item)}: ${title}`}
											android_ripple={{
												color: colors.separator as string,
												borderless: true,
												radius: 20
											}}
											style={{
												width: 40,
												height: 40,
												borderRadius: 20,
												alignItems: 'center',
												justifyContent: 'center',
												backgroundColor: m3.surfaceContainerHighest
											}}
										>
											{runningID === id ? (
												<ActivityIndicator size="small" color={m3.primary} />
											) : (
												<Icon
													name={PinnedItem.actionSystemImage(item)}
													size={18}
													color={PinnedItem.actionTint(item)}
												/>
											)}
										</Pressable>
									) : null}
								</View>
								{index < items.length - 1 ? (
									<View
										style={{
											height: 1,
											marginLeft: 62,
											marginRight: 20,
											backgroundColor: colors.separator
										}}
									/>
								) : null}
							</View>
						);
					})
				)}
			</View>
		</WidgetCard>
	);
}
